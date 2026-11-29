import fs from 'node:fs/promises';
import path from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import addInternationalFormats from 'ajv-formats-draft2019';
import { readJson, writeJson, sha256 } from './common.mjs';

const packageRoot = input => {
  const match=input.replaceAll('\\','/').match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/);
  return match?.[1];
};
export async function inventory(timestamp) {
  const pkg=await readJson('package.json'),lock=await readJson('package-lock.json'),meta=await readJson('build/bundle-meta.json');
  const output=Object.values(meta.outputs)[0];
  const shipped=new Set(Object.entries(output.inputs).filter(([,v])=>v.bytesInOutput>0).map(([p])=>packageRoot(p)).filter(Boolean));
  // Ajv emits validator source from its MIT code templates, even without a runtime helper import.
  shipped.add('ajv');
  await fs.mkdir('dist/licenses',{recursive:true});
  const components=[], deps=[], toolchain=[], payloadLicenses=[];
  for(const [location,item] of Object.entries(lock.packages).sort(([a],[b])=>a.localeCompare(b))) {
    if(!location) continue;
    const name=location.slice(location.lastIndexOf('node_modules/')+13);
    const id=`pkg:npm/${name.startsWith('@') ? '%40'+name.slice(1) : name}@${item.version}`;
    let installed;try{installed=await readJson(`${location}/package.json`);}catch{}
    toolchain.push({name,version:item.version,license:item.license ?? installed?.license ?? 'NOASSERTION',integrity:item.integrity,resolved:item.resolved,dependencies:item.dependencies ?? {},optional:!!item.optional,installed:!!installed,installScript:!!item.hasInstallScript});
    if(!shipped.has(name)) continue;
    if(!installed) throw new Error(`Ausgelieferte Komponente nicht installiert: ${name}`);
    const license=item.license ?? installed.license;
    if(license !== 'MIT') throw new Error(`Ungeprüfte Produktlizenz: ${name} ${license}`);
    const licenseNames=(await fs.readdir(location)).filter(p=>/^(license|licence|notice)(\.|$)/i.test(p));
    if(!licenseNames.length) throw new Error(`Lizenztext fehlt: ${name}`);
    for(const filename of licenseNames) {
      const destination=`licenses/${name.replaceAll('/','-')}-${filename}`;
      await fs.copyFile(`${location}/${filename}`,`dist/${destination}`);
      payloadLicenses.push(destination);
    }
    const [algorithm,content]=item.integrity.split('-');
    const author=typeof installed.author==='string'?installed.author.replace(/\s*<.*$/,''):installed.author?.name;
    const repo=typeof installed.repository==='string'?installed.repository:installed.repository?.url;
    components.push({type:'library','bom-ref':id,name,version:item.version,scope:'required',...(author?{supplier:{name:author}}:{}),purl:id,hashes:[{alg:algorithm==='sha512'?'SHA-512':'SHA-256',content:Buffer.from(content,'base64').toString('hex')}],licenses:[{license:{id:license}}],externalReferences:[{type:'distribution',url:item.resolved},...(repo?[{type:'vcs',url:repo.replace(/^git\+/,'')}]:[])],properties:[{name:'oscal-editor:inventory-scope',value:name==='ajv'?'generated validator code templates':'bundled runtime code'},{name:'oscal-editor:hash-subject',value:'npm package tarball'}]});
    deps.push({ref:id,dependsOn:Object.keys(installed.dependencies??{}).filter(d=>shipped.has(d)).map(d=>{const match=lock.packages[`node_modules/${d}`];return `pkg:npm/${d.startsWith('@')?'%40'+d.slice(1):d}@${match.version}`;})});
  }
  const schemaManifest=await readJson('schemas/manifest.json');
  for(const schema of schemaManifest.schemas) {
    const id=`urn:oscal-schema:${schema.version}:${schema.model}`;
    components.push({type:'data','bom-ref':id,name:`NIST OSCAL ${schema.model} schema`,version:schema.version,supplier:{name:'National Institute of Standards and Technology'},hashes:[{alg:'SHA-256',content:schema.sha256}],licenses:[{license:{id:'CC0-1.0'}}],externalReferences:[{type:'distribution',url:schema.url}],properties:[{name:'oscal-editor:use',value:'compiled into index.html; original schema in source archive'},{name:'oscal-editor:source-path',value:schema.path}]});
    deps.push({ref:id,dependsOn:[]});
  }
  for(const license of schemaManifest.licenses) {
    const raw=await fs.readFile(license.path);if(sha256(raw)!==license.sha256)throw new Error('NIST-Lizenzhash weicht ab');
    await fs.copyFile(license.path,`dist/licenses/${path.basename(license.path)}`);
    payloadLicenses.push(`licenses/${path.basename(license.path)}`);
  }
  const productRef=`urn:oscal-editor:${pkg.version}`;
  const product={type:'application','bom-ref':productRef,name:'OSCAL Editor',version:pkg.version,supplier:{name:pkg.author},licenses:[{license:{id:pkg.license}}],hashes:[{alg:'SHA-256',content:sha256(await fs.readFile('dist/index.html'))}],properties:[{name:'oscal-editor:filename',value:'index.html'}]};
  const sbom={bomFormat:'CycloneDX',specVersion:'1.7',version:1,metadata:{timestamp,tools:{components:[{type:'application',name:'oscal-editor build inventory',version:pkg.version}]},component:product,properties:[{name:'oscal-editor:deployment',value:'Browser and operating system are external deployment prerequisites.'},{name:'oscal-editor:author-signature',value:'Unsigned'}]},components,dependencies:[{ref:productRef,dependsOn:components.map(c=>c['bom-ref'])},...deps],compositions:[{aggregate:'complete',assemblies:[productRef]}]};
  await validateSBOM(sbom);
  await writeJson('dist/SBOM.cdx.json',sbom);
  await writeJson('dist/toolchain-inventory.json',{format:'oscal-editor-toolchain-1',node:process.version,npm:pkg.packageManager,packageLockSha256:sha256(await fs.readFile('package-lock.json')),packages:toolchain,schemaCompiler:{name:'ajv',version:lock.packages['node_modules/ajv'].version},buildSchemaMaterials:await readJson('scripts/schemas/manifest.json'),scope:'All locked build and test materials, including optional platform packages. installed denotes this build host.'});
  return {sbom,licenses:payloadLicenses.sort()};
}
export async function validateSBOM(sbom) {
  const ajv=new Ajv({strict:false,allErrors:true});addFormats(ajv);addInternationalFormats(ajv);
  const schemaEntries=await readJson('scripts/schemas/manifest.json');
  for(const entry of schemaEntries){if(sha256(await fs.readFile(entry.path))!==entry.sha256)throw new Error('Buildschema-Hash weicht ab');}
  for(const file of ['spdx.schema.json','jsf-0.82.schema.json','cryptography-defs.schema.json'])ajv.addSchema(await readJson(`scripts/schemas/${file}`),file);
  const validate=ajv.compile(await readJson('scripts/schemas/bom-1.7.schema.json'));
  if(!validate(sbom))throw new Error(JSON.stringify(validate.errors));
  const refs=new Set([sbom.metadata.component['bom-ref'],...sbom.components.map(c=>c['bom-ref'])]);
  if(refs.size!==sbom.components.length+1)throw new Error('Doppelte SBOM-Referenz');
  for(const d of sbom.dependencies)for(const r of [d.ref,...d.dependsOn])if(!refs.has(r))throw new Error(`SBOM-Referenz fehlt: ${r}`);
}
