import fs from 'node:fs/promises';
import path from 'node:path';
import {filesUnder} from './common.mjs';
const documents=[...(await fs.readdir('.')).filter(f=>f.endsWith('.md')),...(await filesUnder('docs')).filter(f=>f.endsWith('.md'))];
let links=0;
for(const file of documents){
  const text=await fs.readFile(file,'utf8');
  if(/\b(TODO|TBD|change-me|your-name|your-repo|lorem ipsum|coming soon|placeholder)\b/i.test(text))throw new Error(`Unfertiger Dokumenttext: ${file}`);
  const prose=text.replace(/```[\s\S]*?```/g,'');
  for(const match of prose.matchAll(/!?\[[^\]\n]*\]\(([^)\n]+)\)/g)){
    const target=match[1].replace(/^<|>$/g,'').split(/[?#]/)[0];
    if(!target||/^[a-z][a-z\d+.-]*:/i.test(target))continue;
    await fs.access(path.resolve(path.dirname(file),decodeURIComponent(target)));links++;
  }
}
const readme=await fs.readFile('README.md','utf8');
for(const heading of ['Start ohne Installation','Funktionen','Entwicklung','Projektstruktur','Automatisierung und Lieferung','Bekannte Grenzen und Lizenz'])if(!readme.includes(`## ${heading}`))throw new Error(`README-Abschnitt fehlt: ${heading}`);
await fs.access('docs/assets/hero.svg');
console.log(`Dokumentprüfung bestanden: ${documents.length} Markdown-Dateien, ${links} lokale Links/Bildpfade, README-Struktur und unfertige Texte.`);
