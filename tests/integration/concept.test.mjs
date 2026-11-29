import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptFixture } from '../concept-fixture.mjs';
import { validateSchema, validateDocument, resolveProfile, buildConcept, requirementCounts, fulfillment, filterRequirements, emptyFilter, assessSystem, DocumentState, resolveReferences, createDataPackage, openDataPackage, attachmentFromBytes, ownProperty, previewComponents, update, saveEntity, schemaAt, addObjective, planRisk, rows, uuid } from '../../build/core.mjs';
import { unzipSync, zipSync, strToU8 } from 'fflate';

test('eight connected models validate, resolve the profile and keep manual status independent',()=>{
  const {docs,profile,ssp}=conceptFixture();
  for(const doc of docs)assert.deepEqual(validateSchema(doc.current),[],doc.name);
  const resolved=resolveProfile(profile,docs);assert.equal(resolved.complete,true,JSON.stringify(resolved.issues));
  const concept=buildConcept(ssp,docs);
  assert.equal(concept.requirements.length,5);assert.equal(concept.documents.length,8);
  assert.deepEqual(concept.problems,[]);
  assert.deepEqual(fulfillment(concept.requirements),{total:5,applicable:4,fulfilled:1,percent:25});
  assert.deepEqual(requirementCounts(concept.requirements).map(g=>g.total),[2,3]);
  for(const doc of docs)assert.deepEqual(validateDocument(doc,docs).filter(i=>i.severity==='error'),[],doc.name);
  const statuses=concept.requirements.map(r=>r.status);
  assert.deepEqual(statuses,['fulfilled','partial','not-fulfilled','not-assessed','not-applicable']);
  assert.equal(concept.requirements[0].implementations.length,1);
  assert.equal(concept.relations.some(e=>e.type==='assessment'&&e.to===concept.requirements[0].key),true);
});
test('custom part namespaces do not satisfy native statement or objective semantics',()=>{
  const metadata={title:'Namensraumprüfung',version:'1','oscal-version':'1.2.3','last-modified':'2026-09-15T00:00:00Z'};
  const catalog=new DocumentState('namespaces.json',JSON.stringify({catalog:{uuid:uuid(),metadata,controls:[{id:'a',title:'A',parts:[{id:'custom',name:'statement',ns:'urn:test:custom',prose:'Eigene Erweiterung.'},{id:'native',name:'statement',prose:'Native Anforderung.'}]}]}}));
  assert.deepEqual(validateSchema(catalog.current),[]);
  assert.equal(rows(catalog)[0].description,'Native Anforderung.');
  assert.equal(buildConcept(catalog,[catalog]).requirements[0].description,'Native Anforderung.');
  const {docs,assessment}=conceptFixture(), source=docs.find(doc=>doc.identity.model==='catalog');
  const objective=source.current.entries.find(entry=>entry.key==='id'&&entry.node.value==='org-1_obj');
  source.setReadOnly(false);update(source,[{path:objective.pointer.replace(/\/id$/,'/ns'),value:'urn:test:custom'}],'Test');
  assert.equal(resolveReferences(assessment,docs).find(reference=>reference.value==='org-1_obj').status,'missing');
});
test('status updates preserve unknown fields, do not touch other documents and require reasons',()=>{
  const {docs,ssp}=conceptFixture(),path='/system-security-plan/control-implementation/implemented-requirements/0';
  update(ssp,[{path:path+'/props/-1',value:{ns:'urn:unknown:test',name:'keep',value:'äöü'}}],'Test');
  const originals=docs.filter(d=>d!==ssp).map(d=>d.current.text);
  const values={status:'partial',reason:'Ein Teil fehlt.',owner:'ISB',evidence:'DMS-2026',remarks:'Prüfung offen.'};
  assessSystem(ssp,path,values);
  assert.equal(ownProperty(ssp.current.value['system-security-plan']['control-implementation']['implemented-requirements'][0],'assessment-status'),'partial');
  assert.equal(ssp.current.value['system-security-plan']['control-implementation']['implemented-requirements'][0].props.some(p=>p.ns==='urn:unknown:test'&&p.value==='äöü'),true);
  const text=ssp.current.text;
  assert.throws(()=>assessSystem(ssp,path,{...values,reason:''}));
  assert.throws(()=>assessSystem(ssp,path,{...values,status:'invented'}));
  assert.equal(ssp.current.text,text);assert.deepEqual(docs.filter(d=>d!==ssp).map(d=>d.current.text),originals);
});
test('counting is qualified by source, ignores duplicate implementation rows and filters all five states',()=>{
  const {docs,ssp}=conceptFixture(),c=buildConcept(ssp,docs);
  const duplicates=[...c.requirements,...c.requirements];
  assert.equal(fulfillment(duplicates).total,5);assert.equal(requirementCounts(duplicates).reduce((n,g)=>n+g.total,0),5);
  assert.equal(requirementCounts([{...c.requirements[0],group:'Obergruppe / Konkrete Praktik'}])[0].label,'Konkrete Praktik');
  assert.equal(filterRequirements({...c,requirements:[{...c.requirements[0],group:'Obergruppe / Konkrete Praktik'}]},{...emptyFilter(),group:'Obergruppe'}).length,1);
  for(const r of c.requirements)assert.equal(filterRequirements(c,{...emptyFilter(),status:r.status}).length,1);
  assert.equal(filterRequirements(c,{...emptyFilter(),evidence:'present'}).length,1);
  assert.equal(fulfillment([c.requirements[4]]).percent,null);
  const second={...c.requirements[0],key:'other.json::/catalog/controls/0',groupId:'other::group'};
  assert.equal(fulfillment([...c.requirements,second]).total,6);
});
test('component transfer rejects a different catalog with identical control IDs',()=>{
  const {docs,catalog,definition,ssp}=conceptFixture();
  const other=new DocumentState('foreign.json',catalog.current.text);docs.push(other);
  update(definition,[{path:'/component-definition/components/0/control-implementations/0/source',value:other.name}],'Test');
  const preview=previewComponents(definition,ssp,docs);
  assert.equal(preview.requirements.size,0);assert.equal(preview.skipped.length,5);
});
test('package round-trip verifies JSON and unchanged attachment bytes and rejects corruption and traversal',async()=>{
  const {docs}=conceptFixture(), bytes=new TextEncoder().encode('Fiktiver Nachweis – äöü');
  const attachment=await attachmentFromBytes('Nachweis.txt',bytes,'text/plain');
  const zipped=await createDataPackage(docs,[attachment],{'bericht.html':'<!doctype html><title>Prüfung</title>'});
  const reopened=await openDataPackage(zipped);
  assert.deepEqual(reopened.documents.map(d=>d.text),docs.map(d=>d.current.text));assert.deepEqual(reopened.attachments[0].bytes,bytes);
  const entries=unzipSync(zipped);entries[attachment.path]=strToU8('beschädigt');
  await assert.rejects(()=>openDataPackage(zipSync(entries)),/Prüfsumme/);
  await assert.rejects(()=>openDataPackage(zipSync({'../falsch.json':strToU8('{}')})),/Paketpfad/);
});
test('imports through back-matter resources and explicit URLs stay scoped to selected files',()=>{
  const {docs,catalog,profile}=conceptFixture();
  const id='ee39524b-3579-4129-a48b-35bdf688a074';
  update(profile,[{path:'/profile/imports/0/href',value:'#'+id},{path:'/profile/back-matter',value:{resources:[{uuid:id,rlinks:[{href:'https://catalog.invalid/selected.json'}]}]}}],'Test');
  assert.equal(resolveProfile(profile,docs).complete,false);
  profile.bindings.set('https://catalog.invalid/selected.json',catalog);
  assert.equal(resolveProfile(profile,docs).complete,true);
  assert.equal(resolveReferences(profile,docs).find(r=>r.pointer==='/profile/imports/0/href').targetDocument,catalog);
});
test('native descriptors preserve content fields and mutually exclusive alternatives in every supported version',()=>{
  for(const version of ['1.1.3','1.2.3']){
    assert.equal(schemaAt(version+'/assessment-results','/assessment-results/results/0/findings/0/title').type,'string');
    assert.equal(schemaAt(version+'/assessment-results','/assessment-results/results/0/findings/0/description').type,'string');
    assert.equal(schemaAt(version+'/profile','/profile/merge').required?.includes('flat')||false,false);
  }
});
test('native editing preserves unknown members but does not conceal newly introduced schema errors',()=>{
  const {ssp}=conceptFixture(),path='/system-security-plan/system-characteristics';
  update(ssp,[{path:path+'/foreign-extension',value:{label:'Unbekannt',keep:[1,2,3]}}],'Test');
  const before=structuredClone(ssp.current.value['system-security-plan']['system-characteristics']);
  saveEntity(ssp,path,{...before,description:'Gezielte Änderung mit unveränderter Erweiterung.'});
  assert.deepEqual(ssp.current.value['system-security-plan']['system-characteristics']['foreign-extension'],before['foreign-extension']);
  assert.throws(()=>saveEntity(ssp,path,{...before,'system-name':null}));
});
test('objectives can be added through a profile and risk treatment uses native POAM structures',()=>{
  const {docs,profile,ssp,assessment}=conceptFixture(),poam=docs.find(d=>d.identity.model==='plan-of-action-and-milestones');
  addObjective(profile,'ORG-2','org-2_obj_extra','Prüfung der Vollständigkeit.',docs);
  assert.ok(resolveProfile(profile,docs).catalog.current.entries.some(e=>e.node.value==='org-2_obj_extra'));
  planRisk(assessment,'/assessment-results/results/0/risks/0',poam,'Rücksicherung','Test durchführen.','2026-12-20T23:59:59Z');
  assert.deepEqual(validateSchema(poam.current),[]);
  assert.equal(poam.current.value['plan-of-action-and-milestones']['poam-items'].length,2);
  assert.deepEqual(buildConcept(ssp,docs).requirements.map(r=>r.status),['fulfilled','partial','not-fulfilled','not-assessed','not-applicable']);
});

test('risk treatment carries dependent observations and their provenance into the measures document',()=>{
  const {docs,assessment}=conceptFixture(), poam=docs.find(d=>d.identity.model==='plan-of-action-and-milestones');
  const observation=assessment.current.value['assessment-results'].results[0].observations[0];
  update(assessment,[{path:'/assessment-results/results/0/risks/0/related-observations',value:[{'observation-uuid':observation.uuid}]}],'Test');
  update(poam,[{path:'/plan-of-action-and-milestones/risks',value:undefined}],'Test');
  planRisk(assessment,'/assessment-results/results/0/risks/0',poam,'Nachprüfung','Nachweis prüfen.','2026-12-20T23:59:59Z');
  assert.equal(poam.current.value['plan-of-action-and-milestones'].observations[0].uuid,observation.uuid);
  assert.deepEqual(validateDocument(poam,docs).filter(i=>i.severity==='error'),[]);
});
