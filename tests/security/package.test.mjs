import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8,unzipSync} from 'fflate';
import {conceptFixture} from '../concept-fixture.mjs';
import {attachmentFromBytes,boundedUnzip,createDataPackage,openDataPackage,portablePath,LIMITS,DocumentState,packageDocuments,update} from '../../build/core.mjs';
test('attachment limits cover per-file, overall bytes and count',async()=>{
  await assert.rejects(()=>attachmentFromBytes('large.bin',new Uint8Array(LIMITS.attachmentBytes+1)),/16 MiB/);
  const block=new Uint8Array(LIMITS.attachmentBytes);
  await assert.rejects(()=>attachmentFromBytes('small.txt',new Uint8Array(1),'text/plain',Array.from({length:4},()=>({bytes:block}))),/64 MiB/);
  await assert.rejects(()=>attachmentFromBytes('small.txt',new Uint8Array(1),'text/plain',Array.from({length:128},()=>({bytes:new Uint8Array()}))),/128/);
});
test('package paths reject traversal, absolute and reserved names and case collisions',async()=>{
  for(const path of ['../a.json','/a.json','C:/a.json','a\\b.json','a/../b.json','CON.json','Anlagen/NUL.txt','a//b','a. /b'])assert.throws(()=>portablePath(path));
  assert.throws(()=>boundedUnzip(zipSync({'a.json':strToU8('{}'),'A.json':strToU8('{}')})),/doppelte/);
  const {docs}=conceptFixture();await assert.rejects(()=>createDataPackage(docs,[],{'oscal-paket.json':'{}'}),/Doppelter/);
});
test('incomplete and expanded oversized ZIP files are rejected before import',()=>{
  const valid=zipSync({'a.json':strToU8('{}')});
  assert.throws(()=>boundedUnzip(valid.subarray(0,valid.length-10)),/ZIP/);
  assert.throws(()=>boundedUnzip(zipSync({'large.bin':new Uint8Array(LIMITS.attachmentBytes+1)})),/16 MiB|Größenlimit/);
});
test('manifest hash and file count are checked and original exports remain byte identical',async()=>{
  const {docs}=conceptFixture();const bytes=await createDataPackage(docs,[]);
  const entries=unzipSync(bytes);const manifest=JSON.parse(new TextDecoder().decode(entries['oscal-paket.json']));
  manifest.documents[0].sha256='0'.repeat(64);entries['oscal-paket.json']=strToU8(JSON.stringify(manifest));
  await assert.rejects(()=>openDataPackage(zipSync(entries)),/Prüfsumme/);
  const unchanged=packageDocuments(docs);assert.deepEqual(unchanged.documents.map(d=>d.current.text),docs.map(d=>d.current.text));
  const imported=new DocumentState('future.json',JSON.stringify({catalog:{uuid:'0f4fed35-ecea-44b6-9158-dd5f938d9535',metadata:{title:'Zukunft','oscal-version':'99.0',version:'1'}}}));
  assert.equal(packageDocuments([imported],true,true).documents[0].current.text,imported.current.text);
});
test('package URI rewrites and metadata refresh are explicit and preserve semantic version',()=>{
  const {docs,profile,catalog}=conceptFixture();
  update(profile,[{path:'/profile/imports/0/href',value:'https://source.invalid/catalog'}],'Test');profile.bindings.set('https://source.invalid/catalog',catalog);
  const ordinary=packageDocuments(docs);assert.equal(ordinary.documents.find(d=>d.name===profile.name).current.text,profile.current.text);
  const prepared=packageDocuments(docs,true,true).documents.find(d=>d.name===profile.name);
  assert.equal(prepared.current.value.profile.imports[0].href,encodeURIComponent(catalog.name));
  assert.notEqual(prepared.current.value.profile.uuid,profile.current.value.profile.uuid);
  assert.equal(prepared.current.value.profile.metadata.version,profile.current.value.profile.metadata.version);
});

test('exports fit importer bounds and reject conflicting OSCAL attachment hashes',async()=>{
  const {docs,ssp}=conceptFixture();
  await assert.rejects(()=>createDataPackage(docs,[],{'Bericht.html':'a'.repeat(LIMITS.attachmentBytes+1)}),/16 MiB/);
  const attachment=await attachmentFromBytes('Nachweis.txt',strToU8('Fiktiver Nachweis'));
  update(ssp,[{path:'/system-security-plan/back-matter/resources/0/rlinks',value:[{href:attachment.path,hashes:[{algorithm:'SHA-256',value:'0'.repeat(64)}]}]}],'Test');
  await assert.rejects(()=>createDataPackage(docs,[attachment]),/unterschiedliche Prüfsummen/);
  update(ssp,[{path:'/system-security-plan/back-matter/resources/0/rlinks/0/hashes/0/value',value:attachment.sha256}],'Test');
  const bytes=await createDataPackage(docs,[attachment]);assert.equal((await openDataPackage(bytes)).attachments.length,1);
  const entries=unzipSync(bytes), manifest=JSON.parse(new TextDecoder().decode(entries['oscal-paket.json']));
  entries[ssp.name]=strToU8(new TextDecoder().decode(entries[ssp.name]).replace(attachment.sha256,'0'.repeat(64)));
  const {createHash}=await import('node:crypto');
  manifest.documents.find(d=>d.path===ssp.name).sha256=createHash('sha256').update(entries[ssp.name]).digest('hex');
  entries['oscal-paket.json']=strToU8(JSON.stringify(manifest));
  await assert.rejects(()=>openDataPackage(zipSync(entries)),/unterschiedliche Prüfsummen/);
});

test('the JSON document count permits 64 files and refuses 65 atomically',async()=>{
  const {catalog}=conceptFixture(), docs=Array.from({length:64},(_,i)=>new DocumentState('katalog-'+i+'.json',catalog.current.text));
  assert.equal((await openDataPackage(await createDataPackage(docs,[]))).documents.length,64);
  await assert.rejects(()=>createDataPackage([...docs,new DocumentState('katalog-65.json',catalog.current.text)],[]),/64 Dokumente/);
  assert(docs.every(d=>d.current.text===catalog.current.text));
});
