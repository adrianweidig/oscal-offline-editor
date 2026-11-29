import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export const sha256 = data => createHash('sha256').update(data).digest('hex');
export const readJson = async p => JSON.parse(await fs.readFile(p,'utf8'));
export const writeJson = async (p,v) => fs.writeFile(p,JSON.stringify(v,null,2)+'\n');
export async function filesUnder(dir) {
  const out=[];
  for (const e of await fs.readdir(dir,{withFileTypes:true})) {
    const p=`${dir}/${e.name}`;
    if(e.isDirectory()) out.push(...await filesUnder(p)); else if(e.isFile()) out.push(p);
  }
  return out.sort();
}
export function git(args) { return execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim(); }
export async function sourceFiles() {
  const raw=execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{encoding:'utf8',windowsHide:true});
  const paths=[...new Set(raw.split('\0').filter(Boolean))].sort();
  return Promise.all(paths.map(async p=>({path:p,sha256:sha256(await fs.readFile(p))})));
}
