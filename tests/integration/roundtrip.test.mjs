import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DocumentState, parseDocument, validateSchema, validateDocument } from '../../build/core.mjs';
import { text, fixture, open } from '../helpers.mjs';

test('golden: unchanged file remains byte-for-byte identical including whitespace', () => {
  assert.equal(new DocumentState('catalog.json',text).exportText(),text);
});
test('golden: targeted field replacement, reopen, validation and preserved metadata', () => {
  const d = open(DocumentState); d.replaceScalar('/catalog/metadata/title','Überarbeiteter Katalog');
  const expected = text.replace('Synthetischer Sicherheitskatalog','Überarbeiteter Katalog');
  assert.equal(d.exportText(),expected);
  const again = new DocumentState('catalog-bearbeitet.json',d.exportText());
  assert.deepEqual(validateSchema(again.current),[]);
  assert.equal(again.current.value.catalog.uuid,fixture().catalog.uuid);
  assert.equal(again.current.value.catalog.metadata['last-modified'],fixture().catalog.metadata['last-modified']);
});
test('golden: unknown extension fields, BSI-style properties, back matter and arrays survive', () => {
  const f = fixture(); f.catalog['x-extension'] = { empty: [], obj: {}, values: [3,2,1], number: 0.125, 'ö': '雪' };
  const original = JSON.stringify(f,null,3);
  const d = open(DocumentState,original); d.replaceScalar('/catalog/metadata/title','Neu');
  const result = JSON.parse(d.exportText()); result.catalog.metadata.title = f.catalog.metadata.title;
  assert.deepEqual(result,f);
  assert.equal(validateSchema(d.current)[0].source,'schema');
});
test('unknown versions and unsafe numbers remain read-only and export exactly', () => {
  for (const raw of [text.replace('"1.1.3"','"9.0.0"'),text.replace('"normal"','9007199254740993'),text.replace('"normal"','0.123456789123456789'),text.replace('"normal"','1e999')]) {
    const d = new DocumentState('catalog.json',raw);
    assert.equal(d.forcedReadOnly,true); assert.throws(() => d.setReadOnly(false)); assert.equal(d.exportText(),raw);
  }
});
test('schema failures locate required fields precisely', () => {
  const f = fixture(); delete f.catalog.metadata.title;
  const issues = validateSchema(parseDocument(JSON.stringify(f)));
  assert.equal(issues[0].pointer,'/catalog/metadata/title'); assert.equal(issues[0].severity,'error');
});
test('UUID duplicates and broken UUID references have separate semantic findings', () => {
  const f = fixture(); f.catalog['back-matter'].resources[0].uuid = f.catalog.uuid;
  const d = new DocumentState('catalog.json',JSON.stringify(f));
  const issues = validateDocument(d,[d]);
  assert.ok(issues.some(i => i.source === 'semantic' && /mehrfach/.test(i.message)));
  assert.ok(issues.some(i => i.source === 'reference'));
});
