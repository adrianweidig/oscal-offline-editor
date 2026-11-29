import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DocumentState, validateSchema, searchEntries, validateDocument } from '../build/core.mjs';
import { sha256, writeJson } from './common.mjs';
const file=process.argv[2] ?? 'tests/fixtures/catalog.json';
const text=await fs.readFile(file,'utf8');
const samples={load:[],schema:[],referencesAndSemantics:[],search:[],export:[]};
for(let i=0;i<7;i++) {
  let t=performance.now();const doc=new DocumentState(path.basename(file),text);samples.load.push(performance.now()-t);
  t=performance.now();validateSchema(doc.current);samples.schema.push(performance.now()-t);
  t=performance.now();validateDocument(doc,[doc]);samples.referencesAndSemantics.push(performance.now()-t);
  t=performance.now();searchEntries(doc.current,'sicher');samples.search.push(performance.now()-t);
  t=performance.now();Buffer.from(doc.exportText(),'utf8');samples.export.push(performance.now()-t);
}
const stats=Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,{medianMs:+[...v].sort((a,b)=>a-b)[3].toFixed(3),maxMs:+Math.max(...v).toFixed(3)}]));
const report={file:path.basename(file),sha256:sha256(text),bytes:Buffer.byteLength(text),node:process.version,platform:`${os.platform()} ${os.release()} ${os.arch()}`,cpu:os.cpus()[0].model,logicalCpus:os.cpus().length,physicalMemoryMiB:Math.round(os.totalmem()/1048576),samples:7,stats,processPeakRSSMiB:+(process.resourceUsage().maxRSS/1024).toFixed(2),scope:'Node process including all compiled validators; not a target-client RAM guarantee'};
await fs.mkdir('output/verification',{recursive:true});
await writeJson(`output/verification/performance-${sha256(text).slice(0,12)}.json`,report);console.log(JSON.stringify(report,null,2));
