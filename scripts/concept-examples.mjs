import fs from 'node:fs/promises';
import {conceptFixture} from '../tests/concept-fixture.mjs';
import {DocumentState,validateSchema,validateDocument} from '../build/core.mjs';
const directory='tests/fixtures/concept';
const {docs}=conceptFixture(),ids=new Map();let count=0;
const normalize=value=>{
  if(Array.isArray(value))return value.map(normalize);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,['last-modified','start'].includes(key)?'2026-09-06T10:00:00Z':normalize(v)]));
  if(typeof value==='string')return value.replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi,id=>{if(!ids.has(id))ids.set(id,'70000000-0000-4000-8000-'+String(++count).padStart(12,'0'));return ids.get(id);});
  return value;
};
const output=docs.map(doc=>new DocumentState(doc.name,JSON.stringify(normalize(doc.current.value),null,2)+'\n'));
await fs.mkdir(directory,{recursive:true});
for(const doc of output){const issues=validateDocument(doc,output);if(validateSchema(doc.current).length||issues.some(i=>i.severity==='error'))throw new Error(doc.name+': '+JSON.stringify(issues));await fs.writeFile(directory+'/'+doc.name,doc.current.text);}
console.log('Acht zusammengehörige fiktive Beispieldateien erzeugt und geprüft.');
