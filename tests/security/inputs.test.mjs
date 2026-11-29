import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument, DocumentState, checkFile, LIMITS, resolveReferences } from '../../build/core.mjs';
import { text, fixture, open } from '../helpers.mjs';

for (const [name,raw] of [
  ['duplicate','{"a":1,"a":2}'],['escaped duplicate','{"a":1,"\\u0061":2}'],
  ['prototype','{"__proto__":{"polluted":true}}'],['constructor','{"a":{"constructor":{}}}'],['prototype key','{"prototype":0}'],
  ['trailing comma','{"a":1,}'],['comment','{"a":1/* hi */}'],['HTML file','<html>not JSON</html>'],
  ['escape','{"a":"\\x20"}'],['Unicode escape','{"a":"\\uZZZZ"}'],['unpaired high surrogate','{"a":"\\ud800"}'],['unpaired low surrogate','{"a":"\\udc00"}'],['BOM','\ufeff{}'],
  ['truncated','{"catalog":'],['unexpected root','[1,2]'],
]) test(`rejects ${name}`, () => { assert.throws(() => parseDocument(raw)); assert.equal({}.polluted,undefined); });
test('depth, strings, arrays, filename and file size are bounded', () => {
  assert.throws(() => parseDocument('}'.repeat(60)+'{"a":'.repeat(60)+'0'+'}'.repeat(60)), /Klammern/);
  assert.throws(() => parseDocument('{"a":'.repeat(60) + '0' + '}'.repeat(60)), /Verschachtelung/);
  assert.throws(() => parseDocument(JSON.stringify({a:'a'.repeat(LIMITS.string+1)})), /Textfeld/);
  assert.throws(() => parseDocument(JSON.stringify({a:Array(LIMITS.array+1).fill(0)})), /Array/);
  assert.throws(() => checkFile('evil.html',1)); assert.throws(() => checkFile('data.json',LIMITS.fileBytes+1));
  assert.throws(() => parseDocument(' '.repeat(LIMITS.fileBytes+1)));
});
test('HTML, event handlers and scripts stay literal values', () => {
  const f = fixture(); const payload = '<img src="https://invalid.test/x" onerror="alert(1)"><script>alert(1)</script>';
  f.catalog.metadata.title = payload;
  const d = new DocumentState('catalog.json',JSON.stringify(f));
  assert.equal(d.current.value.catalog.metadata.title,payload); assert.equal(JSON.parse(d.exportText()).catalog.metadata.title,payload);
});
test('malicious schema and resource links never resolve as executable resources', () => {
  const f = fixture(); f.$schema = 'https://invalid.test/schema';
  for (const url of ['javascript:alert(1)','data:text/html,hi','file:///C:/secret','%6aavascript:alert(1)']) {
    f.catalog.groups[0].controls[0].links[0].href = url;
    const d = new DocumentState('catalog.json',JSON.stringify(f));
    assert.equal(resolveReferences(d,[d])[0].status,'blocked');
  }
});
test('valid surrogate pairs and numeric tokens are preserved', () => {
  const raw=text.replace('Synthetischer Sicherheitskatalog','Übung 😀 \\uD83D\\uDE00');
  assert.equal(new DocumentState('data.json',raw).exportText(),raw);
});
test('numeric form tokens are checked before conversion and cannot round silently', () => {
  const raw = text.replace('"normal"','123');
  const d = open(DocumentState,raw);
  assert.throws(() => d.replaceScalarToken('/catalog/groups/0/controls/0/props/0/value','9007199254740993'), /Zahl/);
  assert.throws(() => d.replaceScalarToken('/catalog/groups/0/controls/0/props/0/value','1,"injected":2'), /skalarer/);
  assert.equal(d.exportText(),raw);
});
