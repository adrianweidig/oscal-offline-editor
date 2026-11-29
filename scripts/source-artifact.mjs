import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {git,sha256} from './common.mjs';
const commit=git(['rev-parse','HEAD']),short=commit.slice(0,12);
const branch=(process.env.GITHUB_REF_NAME ?? git(['branch','--show-current'])).replace(/[^a-zA-Z0-9._-]/g,'-')||'detached';
const filename=`oscal-editor-source-${branch}-${short}.zip`;
await fs.mkdir('release',{recursive:true});
execFileSync('git',['archive','--format=zip',`--prefix=oscal-editor-${short}/`,`--output=release/${filename}`,commit],{stdio:'inherit',windowsHide:true});
let base;try{base=execFileSync('git',['describe','--tags','--abbrev=0',`${commit}^`],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}catch{}
const history=git(['log','--format=%h %s',...(base?[`${base}..${commit}`]:['-10'])]);
const notes=`# Quellartefakt\n\nRepository: ${process.env.GITHUB_REPOSITORY ?? 'Lokales Repository ohne konfigurierte Veröffentlichung'}\nBranch: ${branch}\nCommit: ${commit}\nKurz-SHA: ${short}\nEvent: ${process.env.GITHUB_EVENT_NAME ?? 'local'}\nActor: ${process.env.GITHUB_ACTOR ?? 'Lokaler Buildkontext'}\nUTC: ${new Date().toISOString()}\nZIP: ${filename}\n\n## Änderungen ${base ? 'seit '+base : '(letzte Commits)'}\n\n${history}\n\nDas Laufzeit-ZIP wird separat durch npm run release erzeugt. Keine Tags oder GitHub Releases werden erstellt. Docker ist für die statische Anwendung nicht vorgesehen.\n`;
await fs.writeFile('release/RELEASE-NOTES.md',notes);
await fs.writeFile('release/SOURCE-SHA256SUMS',(await Promise.all([filename,'RELEASE-NOTES.md'].map(async file=>`${sha256(await fs.readFile(`release/${file}`))}  ${file}`))).join('\n')+'\n');
