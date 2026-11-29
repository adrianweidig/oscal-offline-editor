import fs from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { sha256, readJson } from './common.mjs';
import { validateSBOM } from './sbom.mjs';
const sums=await fs.readFile('release/SHA256SUMS','utf8');
let archive;
for(const line of sums.trim().split('\n')) {
  const [hash,file]=line.split('  ');
  if(!/^[\w.-]+$/.test(file))throw new Error('Ungültiger Releasepfad');
  const data=await fs.readFile(`release/${file}`);
  if(sha256(data)!==hash)throw new Error(`Checksum mismatch: ${file}`);
  if(file.endsWith('.zip'))archive=unzipSync(data);
}
if(!archive)throw new Error('ZIP fehlt');
const root=Object.keys(archive)[0].split('/')[0]+'/';
const inside=Buffer.from(archive[root+'SHA256SUMS']).toString('utf8');
const expected=new Set([root+'SHA256SUMS',root+'provenance.json']);
for(const line of inside.trim().split('\n')) {
  const [hash,file]=line.split('  ');expected.add(root+file);
  if(!archive[root+file]||sha256(archive[root+file])!==hash)throw new Error(`ZIP-Inhalt weicht ab: ${file}`);
}
if(Object.keys(archive).some(p=>!expected.has(p)||p.includes('..')||p.includes('\\')))throw new Error('Unerwarteter ZIP-Eintrag');
if(Object.keys(archive).some(p=>/\.(exe|msi|jar|dll|bat|cmd|ps1)$/i.test(p)))throw new Error('Ausführbare Datei im Browserpaket');
const sbom=JSON.parse(Buffer.from(archive[root+'SBOM.cdx.json']).toString('utf8'));
await validateSBOM(sbom);
if(sbom.metadata.component.hashes[0].content!==sha256(archive[root+'index.html']))throw new Error('SBOM benennt falsches HTML');
const prov=JSON.parse(Buffer.from(archive[root+'provenance.json']).toString('utf8'));
for(const s of prov.subject)if(sha256(archive[root+s.name])!==s.digest.sha256)throw new Error(`Provenance-Subject weicht ab: ${s.name}`);
if(JSON.stringify(prov)!==JSON.stringify(await readJson('release/provenance.json')))throw new Error('Externe Provenance weicht vom ZIP ab');
const contextSum=(await fs.readFile('release/CONTEXT-SHA256SUMS','utf8')).trim();
if(!/^[a-f0-9]{64}  build-run\.json$/.test(contextSum)||sha256(await fs.readFile('release/build-run.json'))!==contextSum.slice(0,64))throw new Error('Buildkontext-Hash weicht ab');
console.log(`Release geprüft: ${Object.keys(archive).length} ZIP-Einträge, ${sbom.components.length} Komponenten, alle Hashes und CycloneDX-1.7-Schema gültig.`);
