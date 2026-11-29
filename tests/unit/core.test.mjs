import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument, detect, escapePointer, childPointer, DocumentState, differences, resolveReferences, referenceCycles, validUuid, classifyLink, searchEntries, exportName } from '../../build/core.mjs';
import { text, fixture, open } from '../helpers.mjs';

test('model and exact OSCAL version derive from structure, not $schema', () => {
  const f = fixture(); f.$schema = 'https://invalid.test/attacker.json';
  assert.deepEqual(detect(parseDocument(JSON.stringify(f))), {model:'catalog',version:'1.1.3',supported:true,label:'Katalog'});
  f.profile = {};
  assert.equal(detect(parseDocument(JSON.stringify(f))).supported, false);
});
test('RFC 6901 pointers preserve slashes, tildes, empty and Unicode keys', () => {
  assert.equal(escapePointer('a~/b'), 'a~0~1b');
  assert.equal(childPointer('/ä', ''), '/ä/');
  assert.ok(parseDocument('{"a~/b":{"":1}}').nodes.has('/a~0~1b/'));
});
test('read-only is default; replacement, undo and redo are explicit', () => {
  const d = new DocumentState('catalog.json', text);
  assert.throws(() => d.replaceScalar('/catalog/metadata/title','Änderung'), /schreibgeschützt/);
  d.setReadOnly(false); d.replaceScalar('/catalog/metadata/title','Änderung');
  assert.equal(d.dirty,true); assert.equal(differences(d.original,d.current).length,1);
  d.undo(); assert.equal(d.exportText(),text); assert.equal(d.canRedo,true);
  d.redo(); assert.equal(d.current.value.catalog.metadata.title,'Änderung');
  d.markExported(); assert.equal(d.dirty,false); d.undo(); assert.equal(d.dirty,true);
});
test('invalid raw edits and implicit migrations are atomic', () => {
  const d = open(DocumentState);
  assert.throws(() => d.applyText('{'), /Syntax/);
  assert.throws(() => d.applyText(text.replace('"1.1.3"','"1.2.3"')), /migriert/);
  assert.equal(d.exportText(),text);
});
test('local references only resolve inside explicitly selected files', () => {
  const a = new DocumentState('a.json',text);
  assert.equal(resolveReferences(a,[a])[0].status,'resolved');
  const f = fixture(); f.catalog.groups[0].controls[0].links[0].href = 'dir/a.json#4a1f5437-26e2-4355-87a5-6558fb9c6510';
  const b = new DocumentState('b.json',JSON.stringify(f));
  assert.equal(resolveReferences(b,[b])[0].status,'missing');
  assert.equal(resolveReferences(b,[a,b])[0].status,'resolved');
  assert.equal(resolveReferences(b,[a,b,new DocumentState('a.json',text)])[0].status,'ambiguous');
});
test('document cycles terminate without recursive loading', () => {
  const f = fixture(); f.catalog.groups[0].controls[0].links[0].href = 'b.json';
  const a = new DocumentState('a.json',JSON.stringify(f)); f.catalog.groups[0].controls[0].links[0].href = 'a.json';
  const b = new DocumentState('b.json',JSON.stringify(f));
  assert.equal(referenceCycles([a,b]).length,1);
});

test('internal references retain document identity when selected filenames collide', () => {
  const a = new DocumentState('catalog.json',text);
  const b = new DocumentState('catalog.json',text.replace('Synthetischer Sicherheitskatalog','Zweite Arbeitskopie'));
  const ref = resolveReferences(b,[a,b])[0];
  assert.equal(ref.status,'resolved');
  assert.equal(ref.targetDocument,b);
  assert.notEqual(ref.targetDocument,a);
});

test('many duplicate anchors remain ambiguous without repeated index copies', () => {
  const d = {name:'duplicates.json',current:parseDocument(JSON.stringify({items:Array.from({length:8000},()=>({id:'duplicate'})),link:{href:'#duplicate'}}))};
  assert.equal(resolveReferences(d,[d])[0].status,'ambiguous');
});

test('workspace capacity failures leave edits and undo history unchanged', () => {
  let denied = '';
  const d = new DocumentState('catalog.json',text,next=>{if(denied&&next.includes(denied))throw new Error('capacity');});
  d.setReadOnly(false);d.replaceScalar('/catalog/metadata/title','Revision A');d.replaceScalar('/catalog/metadata/title','Revision B');
  const before=d.exportText();denied='Revision C';
  assert.throws(()=>d.replaceScalar('/catalog/metadata/title','Revision C'),/capacity/);assert.equal(d.exportText(),before);
  denied='Revision A';assert.throws(()=>d.undo(),/capacity/);assert.equal(d.exportText(),before);
  denied='';d.undo();denied='Revision B';assert.throws(()=>d.redo(),/capacity/);
  assert.equal(d.current.value.catalog.metadata.title,'Revision A');denied='';d.redo();assert.equal(d.exportText(),before);
});

test('bounded undo and redo retain the most recent forty delta operations', () => {
  const d=open(DocumentState);
  for(let i=0;i<50;i++)d.replaceScalar('/catalog/metadata/title',`Revision ${i}`);
  let count=0;while(d.canUndo){d.undo();count++;}
  assert.equal(count,40);assert.equal(d.current.value.catalog.metadata.title,'Revision 9');
  while(d.canRedo)d.redo();assert.equal(d.current.value.catalog.metadata.title,'Revision 49');
  assert.equal(d.original.text,text);
});
test('UUID and URL checks have explicit semantics', () => {
  assert.equal(validUuid(fixture().catalog.uuid),true); assert.equal(validUuid('wrong'),false);
  for (const link of ['javascript:alert(1)','data:text/html,hi','file:///C:/local','//remote.test','https://user:pass@invalid.test','http:\\invalid.test']) assert.equal(classifyLink(link),'blocked');
  assert.equal(classifyLink('https://www.nist.gov/'),'external');
  assert.equal(classifyLink('../selected.json#id'),'local');
});
test('search, filtering and download naming', () => {
  const d = parseDocument(text);
  assert.ok(searchEntries(d,'WIEDERHERSTELLUNG','controls').length);
  assert.ok(searchEntries(d,'schutzbedarf','props').length);
  assert.equal(exportName('Katalog.json'),'Katalog-bearbeitet.json');
  const precision=parseDocument('{"large-integer":9007199254740993}');
  assert.equal(searchEntries(precision,'9007199254740993').length,1);
  assert.equal(searchEntries(precision,'9007199254740992').length,0);
});
