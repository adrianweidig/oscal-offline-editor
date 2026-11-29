import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { DocumentState, createDocument, rows, validateSchema, validateDocument, parseDocument, assess, ownProperty, update, append, control, applyCatalog, assessmentCsv, mappingEntry, safeName, resolveReferences } from '../../build/core.mjs';
const input = kind => ({kind,title:'Sicherheitskonzept Rechenzentrum',version:'1.0',organization:'Organisation Test',name:'Betrieb',description:'Geltungsbereich Rechenzentrum Nord.',group:'Betrieb',controlId:'SEC-01',type:'service',selectedIds:'',source:'quelle.json',target:'ziel.json',sourceId:'SEC-01',targetId:'B-01',relationship:'equivalent-to',rationale:'Beide Anforderungen verlangen eine Freigabe.'});
for(const kind of ['catalog','component-definition','mapping-collection']) test(`guided ${kind} creation validates against exact NIST schema and starts unsaved`,() => {
  const text=createDocument(input(kind)), state=new DocumentState(`${kind}.json`,text,undefined,true);
  assert.deepEqual(validateSchema(state.current),[]); assert.equal(state.dirty,true); assert.equal(state.readOnly,false);
  assert.equal(state.identity.version,'1.2.3'); const exported=state.exportText(); state.markExported(); assert.equal(state.dirty,false);
  const reopened=new DocumentState(state.name,exported); assert.equal(reopened.readOnly,true); assert.deepEqual(reopened.current.value,state.current.value);
});
test('catalog to organisation: statuses, justifications, scoped props, unknown content and undo round-trip',async() => {
  const catalog=new DocumentState('katalog.json',await fs.readFile('tests/fixtures/catalog.json','utf8'));
  const source=catalog.current.text, controls=rows(catalog);
  const text=createDocument({...input('component-definition'),catalog}), state=new DocumentState('konzept.json',text,undefined,true);
  const requirements=rows(state).filter(r=>r.kind==='requirement'); assert.equal(requirements.length,controls.length);
  assert.equal(requirements[0].status,'not-assessed'); assert.deepEqual(validateSchema(state.current),[]);
  const row=requirements[0]; append(state,`${row.path}/props`,{name:'external-property',ns:'urn:test:custom',value:'behalten'});
  update(state,[{path:`${row.path}/links`,value:[{href:'https://invalid.test/reference',text:'Externer Nachweis'}]}],'Test');
  const before=state.current.text, metadata=state.current.value['component-definition'].metadata;
  assess(state,rows(state).find(r=>r.path===row.path),{status:'partial',description:'Freigabe erfolgt für zwei Systeme.',reason:'Das dritte System ist noch offen.',owner:'Admin-Team',evidence:'DMS-4711, Abschnitt 3, 2026-09-05',remarks:'ISB prüft den Restumfang.'});
  assert.deepEqual(validateSchema(state.current),[]);
  const after=rows(state).find(r=>r.path===row.path); assert.equal(after.status,'partial'); assert.equal(ownProperty(after.value,'assessment-reason'),'Das dritte System ist noch offen.');
  assert.ok(after.value.props.some(p=>p.name==='external-property'&&p.value==='behalten')); assert.equal(after.value.links[0].href,'https://invalid.test/reference');
  assert.deepEqual(state.current.value['component-definition'].metadata,metadata); assert.equal(catalog.current.text,source);
  assert.equal(rows(new DocumentState('konzept.json',state.exportText())).find(r=>r.path===row.path).status,'partial');
  const csv=assessmentCsv(state); for(const term of ['Organisation Test','Rechenzentrum Nord','Teilweise erfüllt','DMS-4711','Admin-Team'])assert.ok(csv.includes(term));
  state.undo(); assert.equal(state.current.text,before); state.redo(); assert.equal(rows(state).find(r=>r.path===row.path).status,'partial');
});
test('assessment rejects conflicting/unknown status and missing justification without mutation',() => {
  const catalog=new DocumentState('k.json',createDocument(input('catalog'))), state=new DocumentState('c.json',createDocument({...input('component-definition'),catalog}),undefined,true), row=rows(state).find(r=>r.kind==='requirement'), before=state.current.text;
  for(const status of ['fulfilled','partial','not-fulfilled','not-applicable','invented'])assert.throws(()=>assess(state,row,{status,description:'Umsetzung',reason:'',owner:'',evidence:'',remarks:''}));
  assert.equal(state.current.text,before); state.setReadOnly(true); assert.throws(()=>assess(state,row,{status:'fulfilled',description:'Maßnahme',reason:'Nachgewiesen',owner:'',evidence:'',remarks:''}));
});
test('add controls and apply a selected catalog without duplicating previously documented requirements',() => {
  const catalog=new DocumentState('katalog.json',createDocument(input('catalog')),undefined,true);
  append(catalog,'/catalog/groups/0/controls',control('SEC-02','Wiederherstellung','Rücksicherung wird geprüft.'));
  const state=new DocumentState('c.json',createDocument(input('component-definition')),undefined,true);
  applyCatalog(state,'/component-definition/components/0',catalog,'SEC-02');
  assert.deepEqual(rows(state).filter(r=>r.kind==='requirement').map(r=>r.id),['SEC-02']);
  applyCatalog(state,'/component-definition/components/0',catalog,'');
  assert.equal(rows(state).filter(r=>r.kind==='requirement').length,2); assert.deepEqual(validateSchema(state.current),[]);
  assert.throws(()=>applyCatalog(state,'/component-definition/components/0',catalog,'UNKNOWN'));
  assert.throws(()=>applyCatalog(state,'/component-definition/components/0',catalog,''));
});
test('mapping collection preserves imported object shape and relation extensions when edited',() => {
  const doc=JSON.parse(createDocument(input('mapping-collection'))); doc['mapping-collection'].mappings=doc['mapping-collection'].mappings[0];
  const state=new DocumentState('mapping.json',JSON.stringify(doc),undefined,true), row=rows(state)[0];
  update(state,[{path:`${row.path}/relationship`,value:'subset-of'}],'Beziehung');
  append(state,'/mapping-collection/mappings/maps',mappingEntry('SEC-02','B-02','intersects-with','Umfang überschneidet sich.'));
  assert.equal(Array.isArray(state.current.value['mapping-collection'].mappings),false); assert.equal(rows(state).length,2); assert.deepEqual(validateSchema(state.current),[]);
});
test('structural edits preserve numeric spelling and unknown subtrees outside the chosen field',() => {
  const text=createDocument(input('catalog')).replace('"version": "1.0"','"version": "1.0", "x-untouched": {"value": 1e+2, "precise": "001", "list": [3,2,1]}');
  const state=new DocumentState('k.json',text,undefined,true); append(state,'/catalog/groups/0/controls',control('SEC-02','Test','Testanforderung.'));
  assert.ok(state.current.text.includes('"x-untouched": {"value": 1e+2, "precise": "001", "list": [3,2,1]}'));
});
test('CSV neutralizes spreadsheet formulas and preserves quotes, semicolons and line breaks',() => {
  const catalog=new DocumentState('k.json',createDocument(input('catalog'))), state=new DocumentState('c.json',createDocument({...input('component-definition'),catalog}),undefined,true), row=rows(state).find(r=>r.kind==='requirement');
  assess(state,row,{status:'partial',description:'Test',reason:'Noch offen',owner:'=1+1',evidence:'"Nachweis"; Datei\nAbschnitt 2',remarks:'\t@SUM(A1)'});
  const csv=assessmentCsv(state); assert.ok(csv.startsWith('\ufeff')); assert.ok(csv.includes('"\'=1+1"')); assert.ok(csv.includes('"\'\t@SUM(A1)"')); assert.ok(csv.includes('""Nachweis""; Datei\nAbschnitt 2'));
});
test('creation requires meaningful fields and portable JSON filenames',() => {
  assert.throws(()=>createDocument({...input('catalog'),title:''})); assert.throws(()=>createDocument({...input('catalog'),controlId:'two words'}));
  for(const name of ['../x.json','CON.json','A/x.json','a.json.exe','a?.json'])assert.throws(()=>safeName(name));
  assert.equal(safeName('Sicherheitskonzept ä.json'),'Sicherheitskonzept ä.json'); assert.ok(parseDocument(createDocument(input('catalog'))));
});
test('reference validation binds requirement and mapping IDs to the selected source and preserves encoded filenames',()=>{
  const catalog=new DocumentState('Katalog #1.json',createDocument(input('catalog')));
  const state=new DocumentState('c.json',createDocument({...input('component-definition'),catalog}),undefined,true);
  assert.equal(resolveReferences(state,[catalog,state])[0].status,'resolved');assert.deepEqual(validateDocument(state,[catalog,state]),[]);
  assert.ok(assessmentCsv(state,[catalog,state]).includes('Geltungsbereich Rechenzentrum Nord.'));
  update(state,[{path:rows(state).find(r=>r.kind==='requirement').path+'/control-id',value:'MISSING'}],'Verweis');
  assert.ok(validateDocument(state,[catalog,state]).some(i=>i.source==='reference'&&i.severity==='error'&&i.pointer.endsWith('/control-id')));
  const mapping=new DocumentState('m.json',createDocument({...input('mapping-collection'),source:encodeURIComponent(catalog.name),target:encodeURIComponent(catalog.name),sourceId:'SEC-01',targetId:'MISSING'}));
  assert.ok(validateDocument(mapping,[catalog,mapping]).some(i=>i.pointer.endsWith('/targets/0/id-ref')&&i.severity==='error'));
});
test('organisation properties remain valid in imported component schema versions',()=>{
  const catalog=new DocumentState('k.json',createDocument(input('catalog')));
  for(const version of ['1.1.2','1.1.3','1.2.2','1.2.3']){
    const text=createDocument({...input('component-definition'),catalog}).replace('"oscal-version": "1.2.3"',`"oscal-version": "${version}"`), state=new DocumentState('c.json',text);state.setReadOnly(false);
    assess(state,rows(state).find(r=>r.kind==='requirement'),{status:'fulfilled',description:'Freigabe dokumentiert.',reason:'Betriebsnachweis liegt vor.',owner:'Betrieb',evidence:'DMS-123',remarks:''});
    assert.deepEqual(validateSchema(state.current),[],version);assert.equal(state.identity.version,version);
  }
});
