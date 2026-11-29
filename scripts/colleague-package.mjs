import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {zipSync,unzipSync} from 'fflate';
import {DocumentState,resolveProfile,catalogControls,buildConcept,validateDocument,validateSchema,attachmentFromBytes,createDataPackage,openDataPackage,ownProps,NS} from '../build/core.mjs';

// Uses an explicitly supplied, previously downloaded BSI collection and verifies its provenance manifest.
const input=process.argv[2];
if(!input)throw new Error('Aufruf: node scripts/colleague-package.mjs <BSI-Beispielordner> [--examples-only]');
const originalRoot=path.resolve(input), provenance=JSON.parse(await fs.readFile(path.join(originalRoot,'HERKUNFT.json'),'utf8'));
const version=JSON.parse(await fs.readFile('package.json','utf8')).version;
const root=path.resolve('output/kollegentest/OSCAL-Editor-Testpaket-'+version);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=new Map(), originals=[];
async function put(name,data) {
  const target=path.resolve(root,name);
  assert(target.startsWith(root+path.sep));
  await fs.mkdir(path.dirname(target),{recursive:true});
  const bytes=typeof data==='string'?Buffer.from(data):data;
  await fs.writeFile(target,bytes);files.set(name,bytes);
}
const catalogName='01-Grundschutz++.json';
const catalogBytes=await fs.readFile(path.join(originalRoot,'02-Grundschutz-Profil','Grundschutz++-resolved_catalog.json'));
const origin=provenance.downloads.find(e=>e.source==='control_layer/Grundschutz++/Grundschutz++-resolved_catalog.json');
assert.equal(sha(catalogBytes),origin.sha256,'BSI-Katalog weicht vom Herkunftsnachweis ab.');
const catalog=new DocumentState(catalogName,catalogBytes.toString('utf8'));
const ids=['GC.2.1','BER.1.1','NOT.1.1','PERS.2.1','SENS.1.1'];
const allControls=catalogControls(catalog.current.value.catalog);
for(const id of ids)assert.equal(allControls.filter(c=>c.value.id===id).length,1);
const idFor=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fixtureNames=(await fs.readdir('tests/fixtures/concept')).filter(n=>n.endsWith('.json')).sort();
const examples=[catalog];
for(const name of fixtureNames.slice(1)) {
  let text=await fs.readFile('tests/fixtures/concept/'+name,'utf8');
  text=text.replaceAll('01-katalog.json',catalogName).replaceAll('Übungskatalog – fiktive Anforderungen','BSI-Grundschutz++ mit fiktiven Übungsdaten');
  ids.forEach((id,i)=>{text=text.replaceAll('org-'+(i+1)+'_obj','uebung-'+id.toLowerCase()+'_obj').replaceAll('org-'+(i+1)+'_smt','uebung-'+id.toLowerCase()+'_smt').replaceAll('ORG-'+(i+1),id);});
  const value=JSON.parse(text), model=Object.keys(value)[0], data=value[model];
  data.metadata.remarks='Fiktive Musterorganisation. Alle Bewertungen, Umsetzungen, Prüfungen, Risiken und Zuordnungen dienen ausschließlich dem Funktionstest; keine Bewertung oder Freigabe durch das BSI.';
  if(model==='profile') {
    data.metadata.title='Übungsprofil – fünf Grundschutz++-Anforderungen';
    data.imports=[{href:catalogName,'include-controls':[{'with-ids':ids}]}];
    data.modify={alters:ids.map(id=>({'control-id':id,adds:[{position:'ending',parts:[
      {id:'uebung-'+id.toLowerCase()+'_smt',name:'statement',prose:'Ergänzende Übungsanforderung: Dokumentieren Sie die Umsetzung für den fiktiven Verbund.'},
      {id:'uebung-'+id.toLowerCase()+'_obj',name:'assessment-objective',prose:'Übungsprüfziel: Feststellen, ob Umsetzung und Fundstelle nachvollziehbar dokumentiert sind.'}
    ]}]}))};
  }
  if(model==='system-security-plan') {
    data.metadata.title='Musterorganisation – erster Grundschutz++-Test';
    data['back-matter'].resources[0].props=[{ns:NS,name:'document-version',value:'1.0'}];
  }
  if(model==='mapping-collection')data.metadata.title='Fiktive Übungszuordnung innerhalb von Grundschutz++';
  examples.push(new DocumentState(name,JSON.stringify(value,null,2)+'\n'));
}
const ssp=examples.find(d=>d.identity.model==='system-security-plan');
const attachment=await attachmentFromBytes('Freigabe-Musterorganisation.txt',Buffer.from('FIKTIVER ÜBUNGSNACHWEIS\n\nMusterorganisation – Freigabe vom 6. September 2026\nDie fiktive Leitung hat die Zuständigkeiten im Übungsverbund dokumentiert.\nDieses Dokument enthält keine realen Organisationsdaten und ist kein Nachweis einer tatsächlichen Erfüllung.\n'),'text/plain');
const system=ssp.current.value['system-security-plan'];
system['back-matter'].resources[0].rlinks=[{href:attachment.path,'media-type':attachment.mediaType,hashes:[{algorithm:'SHA-256',value:attachment.sha256}]}];
examples[examples.indexOf(ssp)]=new DocumentState(ssp.name,JSON.stringify({'system-security-plan':system},null,2)+'\n');
const validation=[];
async function scenario(folder,docs,count) {
  for(const doc of docs)doc.resourcePaths.add(attachment.path);
  const concept=buildConcept(docs.find(d=>d.identity.model==='system-security-plan'),docs);
  assert.equal(concept.baselineComplete,true,concept.problems.join('; '));assert.equal(concept.requirements.length,count);
  for(const doc of docs) {
    assert.deepEqual(validateSchema(doc.current),[],doc.name);
    const issues=validateDocument(doc,docs);assert.deepEqual(issues.filter(i=>i.severity==='error'),[],doc.name);
    validation.push({scenario:folder,document:doc.name,errors:0,warnings:issues.filter(i=>i.severity==='warning').length});
    await put('Beispiele/'+folder+'/JSON/'+doc.name,doc.current.text);
  }
  await put('Beispiele/'+folder+'/JSON/'+attachment.path,attachment.bytes);
  const zip=await createDataPackage(docs,[attachment]);
  const reopened=await openDataPackage(zip);assert.equal(reopened.documents.length,8);assert.equal(reopened.attachments.length,1);
  await put('Beispiele/'+folder+'/Testdaten.zip',zip);
}
await scenario('1-Erster-Test',examples,5);
const large=examples.map(d=>new DocumentState(d.name,d.current.text));
const largeProfile=large.find(d=>d.identity.model==='profile'), profileData=largeProfile.current.value.profile;
profileData.imports=[{href:catalogName,'include-all':{}}];profileData.metadata.title='Übungsprofil – gesamter Grundschutz++-Katalog';
large[large.indexOf(largeProfile)]=new DocumentState(largeProfile.name,JSON.stringify({profile:profileData},null,2)+'\n');
const largeSSP=large.find(d=>d.identity.model==='system-security-plan'), largeSystem=largeSSP.current.value['system-security-plan'];
largeSystem.metadata.title='Musterorganisation – 1.000 Anforderungen und 36 Systeme';
const extraComponents=Array.from({length:36},(_,i)=>({uuid:idFor(i+1),type:'software',title:'Übungssystem '+String(i+1).padStart(2,'0'),description:'Fiktives System für den Größen- und Bedienungstest.',status:{state:'operational'}}));
largeSystem['system-implementation'].components.push(...extraComponents);
largeSystem['system-implementation']['inventory-items'].push(...extraComponents.map((c,i)=>({uuid:idFor(100+i),description:'Fiktiver Inventareintrag '+(i+1),'implemented-components':[{'component-uuid':c.uuid}]})));
const states=['fulfilled','partial','not-fulfilled','not-assessed','not-applicable'];
largeSystem['control-implementation']['implemented-requirements']=allControls.map((c,i)=>ownProps({uuid:idFor(1000+i),'control-id':c.value.id,'by-components':[
  {uuid:idFor(3000+i),'component-uuid':extraComponents[i%36].uuid,description:'Fiktive Umsetzung für den Größenvergleich. Keine reale Wirksamkeitsbewertung.'},
  ...(i%10===0?[{uuid:idFor(5000+i),'component-uuid':extraComponents[(i+1)%36].uuid,description:'Zweite umsetzende Komponente. Die Anforderung zählt weiterhin genau einmal.'}]:[])
]},{'assessment-status':states[i%5],'assessment-reason':i%5===3?'':'Fiktive Bewertung zum Funktionstest; keine fachliche Aussage zur BSI-Anforderung.','responsible-team':i%2?'IT-Betrieb':'ISB'}));
large[large.indexOf(largeSSP)]=new DocumentState(largeSSP.name,JSON.stringify({'system-security-plan':largeSystem},null,2)+'\n');
await scenario('2-Grosser-Verbund',large,1000);
for(const entry of provenance.sets.find(s=>s.directory==='02-Grundschutz-Profil').entries) {
  const name=path.posix.basename(entry.source), bytes=await fs.readFile(path.join(originalRoot,'02-Grundschutz-Profil',name));
  const source=provenance.downloads.find(e=>e.source===entry.source);assert.equal(sha(bytes),source.sha256);
  await put('Beispiele/3-BSI-Originale/'+name,bytes);originals.push({path:'Beispiele/3-BSI-Originale/'+name,...source});
}
const originalDocs=await Promise.all(provenance.sets.find(s=>s.directory==='02-Grundschutz-Profil').entries.map(async e=>new DocumentState(path.posix.basename(e.source),(await fs.readFile(path.join(originalRoot,'02-Grundschutz-Profil',path.posix.basename(e.source)))).toString('utf8'))));
const start=performance.now(), result=resolveProfile(originalDocs.find(d=>d.identity.model==='profile'),originalDocs);
assert.equal(result.complete,true,result.issues.join('; '));assert.equal(catalogControls(result.catalog.current.value.catalog).length,1000);
await put('Hinweise/Beispielpruefung.json',JSON.stringify({productVersion:version,fictionalOrganization:true,requirements:[5,1000],originalBsiProfileRequirements:1000,profileResolutionMilliseconds:Math.round(performance.now()-start),documents:validation},null,2)+'\n');
if(process.argv.includes('--examples-only')){console.log('Beispiele geprüft und erzeugt: '+root);process.exit(0);}
const run=JSON.parse(await fs.readFile('release/build-run.json','utf8')), release=await fs.readFile('release/'+run.artifact);
assert.equal(sha(release),run.sha256);
const releaseFiles=unzipSync(release), prefix='oscal-editor-'+version+'/';
assert(releaseFiles[prefix+'index.html']);assert.equal(sha(releaseFiles[prefix+'index.html']),sha(await fs.readFile('dist/index.html')));
await put('OSCAL-Editor.html',releaseFiles[prefix+'index.html']);
await put('Hinweise/Originales-Programmpaket.zip',release);
for(const [name,data]of Object.entries(releaseFiles))if(name.startsWith(prefix+'licenses/')||['LICENSE','THIRD_PARTY_NOTICES.md','version.json','SBOM.cdx.json','KNOWN-LIMITATIONS.md'].includes(name.slice(prefix.length)))await put('Hinweise/Programm/'+name.slice(prefix.length),data);
await put('Hinweise/BSI-LIZENZ.txt',await fs.readFile(path.join(originalRoot,'LICENSE-BSI.txt')));
await put('Hinweise/HERKUNFT.json',JSON.stringify({repository:provenance.repository,commit:provenance.commit,license:provenance.license,originals,exampleCatalog:{name:catalogName,sha256:sha(catalogBytes),original:origin.source,contentsModified:false},organizationExamples:'Fiktiv; Profil ergänzt ausdrücklich gekennzeichnete Prüfziele und Übungsanforderungen. Originalkatalog unverändert.',classicGrundschutzCatalogIncluded:false,productVersion:version,applicationSha256:sha(releaseFiles[prefix+'index.html'])},null,2)+'\n');
await put('BITTE-ZUERST-LESEN.txt',await fs.readFile('docs/colleague-quick-start.txt'));
await put('WhatsApp-Nachricht.txt','Hi! Hier ist die neue Testversion des OSCAL-Editors mit Grundschutz++-Beispielen. ZIP bitte über „Alle extrahieren“ entpacken und dann „OSCAL-Editor.html“ doppelt anklicken. Im Programm „Dateien öffnen“ wählen und unter „Beispiele → 1-Erster-Test“ die „Testdaten.zip“ öffnen. Damit sind alle zusammengehörigen Dateien auf einmal geladen. Du kannst direkt Anforderungen bewerten, die Graphen und Balken anschauen und einen Bericht erstellen. Eine kurze Anleitung liegt als „BITTE-ZUERST-LESEN.txt“ dabei. Es ist keine Installation nötig und der Editor funktioniert ohne Internet. Alle Organisationsdaten sind frei erfunden. Sag mir bitte vor allem, wo die Bedienung noch unklar ist. Danke!\n');
const sums=[...files].map(([name,bytes])=>sha(bytes)+'  '+name).sort().join('\n')+'\n';
await put('SHA256SUMS',sums);
const archive=Object.fromEntries([...files].map(([name,bytes])=>['OSCAL-Editor-Testpaket-'+version+'/'+name,[new Uint8Array(bytes),{mtime:new Date('2026-09-06T00:00:00Z'),level:9,os:0}]]));
const zip=zipSync(archive), destination='release/OSCAL-Editor-Testpaket-Grundschutz-'+version+'.zip';
await fs.writeFile(destination,zip);await fs.writeFile(destination+'.sha256',sha(zip)+'  '+path.basename(destination)+'\n');
assert.equal(Object.keys(unzipSync(zip)).length,files.size);
console.log(JSON.stringify({destination,bytes:zip.length,sha256:sha(zip),files:files.size,root},null,2));
