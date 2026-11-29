import fs from 'node:fs/promises';
import {parse, version as acornVersion} from 'acorn';
import {transform} from 'esbuild';
import { parseDocument as parseYaml } from 'yaml';
import { createHash } from 'node:crypto';
import { filesUnder, readJson, sha256 } from './common.mjs';
const findings=[];
const runtime=(await filesUnder('src')).filter(p=>p.endsWith('.ts')&&!p.startsWith('src/generated/'));
const forbidden=new Set(['innerHTML','outerHTML','insertAdjacentHTML','eval','Function','fetch','XMLHttpRequest','WebSocket','EventSource','sendBeacon','localStorage','sessionStorage','indexedDB','serviceWorker']);
async function analyze(file,text) {
  const js=file.endsWith('.ts')?(await transform(text,{loader:'ts',target:'es2020'})).code:text;
  const source=parse(js,{ecmaVersion:'latest',sourceType:'module',locations:true});
  function visit(n) {
    if(n.type==='Identifier'&&forbidden.has(n.name)) findings.push(`${file}:${n.loc.start.line}: ${n.name}`);
    if(n.type==='MemberExpression'&&n.computed&&n.property.type==='Literal'&&forbidden.has(n.property.value))findings.push(`${file}: verbotener berechneter Zugriff`);
    for(const value of Object.values(n))if(Array.isArray(value)){for(const item of value)if(item?.type)visit(item);}else if(value?.type)visit(value);
  }
  visit(source);
}
for(const file of runtime)await analyze(file,await fs.readFile(file,'utf8'));
const html=await fs.readFile('dist/index.html','utf8');
for(const tag of ['script','style']) {
  const matches=[...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`,'g'))];
  if(matches.length!==1)throw new Error(`Erwartet genau ein eingebettetes ${tag}-Element`);
  const digest=createHash('sha256').update(matches[0][1]).digest('base64');
  if(!html.includes(`${tag}-src 'sha256-${digest}'`))findings.push(`CSP-${tag}-Hash passt nicht`);
  if(tag==='script')await analyze('dist/index.html#script',matches[0][1]);
}
if(/<(?:script|link|img|iframe|object|embed)\b[^>]*(?:src|href|data)\s*=/i.test(html))findings.push('Extern referenziertes aktives Release-Asset');
if(!html.includes("connect-src 'none'")||/unsafe-eval|unsafe-inline/.test(html))findings.push('CSP gelockert');
const lock=await readJson('package-lock.json'),pkg=await readJson('package.json');
for(const [name,version]of Object.entries({...pkg.dependencies,...pkg.devDependencies})) {
  if(!/^\d+\.\d+\.\d+$/.test(version))findings.push(`Unfixierte Version: ${name}`);
  if(lock.packages[`node_modules/${name}`]?.version!==version)findings.push(`Lock-Abweichung: ${name}`);
}
const allowed=new Set(['MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC','Python-2.0','CC0-1.0','0BSD','MPL-2.0']);
for(const [name,p]of Object.entries(lock.packages))if(name&&(!p.integrity||!allowed.has(p.license)))findings.push(`Ungeklärte Lock-Lizenz/Integrität: ${name}`);
const workflows=await filesUnder('.github');
for(const file of workflows.filter(p=>/\.ya?ml$/.test(p))) {
  const doc=parseYaml(await fs.readFile(file,'utf8'),{uniqueKeys:true});
  if(doc.errors.length)findings.push(`YAML ungültig: ${file}`);
}
for(const entry of (await readJson('schemas/manifest.json')).schemas)if(sha256(await fs.readFile(entry.path))!==entry.sha256)findings.push(`Schema verändert: ${entry.path}`);
await fs.mkdir('output/verification',{recursive:true});
await fs.writeFile('output/verification/static-scan.json',JSON.stringify({tool:'oscal-editor static safety gate',acorn:acornVersion,runtimeFiles:runtime.length,checks:['runtime AST sinks','bundle AST sinks','CSP hashes','no external active assets','exact direct versions','lock integrity and license allowlist','YAML unique keys','schema hashes'],findings,scope:'Project-specific structural rules; not a comprehensive security audit or secret scanner'},null,2));
if(findings.length)throw new Error(findings.join('\n'));
console.log(`Statische Gates bestanden: ${runtime.length} Laufzeitdateien, Releasebundle, Lockfile, Lizenzen, YAML, Schemata.`);
