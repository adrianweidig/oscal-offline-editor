import { Unzip, UnzipInflate, zipSync, strToU8 } from 'fflate';
import { DocumentState } from '../changes/state';
import { LIMITS, InputError } from '../security/limits';
import { parseDocument } from '../json/document';
import { resolveUri } from '../references/resolve';
import { safeName, object, array, string, patchText, uuid, valueAt, type Change, type ObjectValue } from './model';

export interface Attachment {path:string;name:string;mediaType:string;bytes:Uint8Array;sha256:string}
export interface PackageManifest {format:'oscal-editor-package';version:1;documents:{path:string;sha256:string}[];attachments:{path:string;name:string;mediaType:string;sha256:string}[]}
export interface ImportedPackage {documents:{name:string;text:string}[];attachments:Attachment[]}
export async function sha256(bytes:Uint8Array):Promise<string> {
  const digest=await crypto.subtle.digest('SHA-256',bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export function portablePath(path:string):string {
  if(path.length>240 || /[\\<>:"|?*\u0000-\u001f\u007f]/.test(path) || path.startsWith('/') || path.split('/').some(s=>!s||s==='.'||s==='..'||s.endsWith('.')||s.endsWith(' ')||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)))throw new InputError('Unzulässiger Paketpfad: '+path);
  return path;
}
export async function attachmentFromBytes(name:string,bytes:Uint8Array,mediaType='application/octet-stream',existing:Attachment[]=[]):Promise<Attachment> {
  portablePath(name);if(name.includes('/'))throw new InputError('Eine Anlage benötigt einen einfachen Dateinamen.');
  if(bytes.length>LIMITS.attachmentBytes)throw new InputError('Eine Anlage überschreitet 16 MiB.');
  if(existing.length>=LIMITS.attachments || existing.reduce((n,a)=>n+a.bytes.length,0)+bytes.length>LIMITS.attachmentsBytes)throw new InputError('Anlagen überschreiten das Paketlimit von 128 Dateien oder 64 MiB.');
  const hash=await sha256(bytes), path='Anlagen/'+hash.slice(0,12)+'-'+name;
  return {path,name,bytes,mediaType,sha256:hash};
}
export function transportChanges(doc:DocumentState,selected:DocumentState[],refreshMetadata=false):Change[] {
  const changes:Change[]=[];
  if(doc.forcedReadOnly)return changes;
  for(const e of doc.current.entries) {
    if(e.node.type!=='string'||!['href','source'].includes(e.key))continue;
    const value=String(e.node.value), hash=value.indexOf('#'), base=hash<0?value:value.slice(0,hash);
    if(!base)continue;
    const target=resolveUri(doc,base,selected).targetDocument;
    const replacement=target?encodeURIComponent(target.name)+(hash<0?'':value.slice(hash)):'';
    if(target && selected.includes(target as DocumentState)&&replacement!==value)changes.push({path:e.pointer,value:replacement});
  }
  if(refreshMetadata && (doc.changed||doc.isNew||changes.length)) {
    const root='/'+doc.identity.model;changes.push({path:root+'/uuid',value:uuid()},{path:root+'/metadata/last-modified',value:new Date().toISOString()});
  }
  return changes;
}
export function packageDocuments(documents:DocumentState[],rewrite=false,refreshMetadata=false):{documents:DocumentState[];changes:{name:string;edits:Change[]}[]} {
  const names=new Set<string>(), changes:{name:string;edits:Change[]}[]=[];
  const copies=documents.map(doc=>{
    safeName(doc.name);if(names.has(doc.name.toLocaleLowerCase('en')))throw new InputError('Gleichnamige Dokumente sind im Paket mehrdeutig.');names.add(doc.name.toLocaleLowerCase('en'));
    const edits=transportChanges(doc,documents,refreshMetadata).filter(e=>rewrite||e.path.endsWith('/uuid')||e.path.endsWith('/last-modified'));
    if(edits.length)changes.push({name:doc.name,edits});
    const copy=new DocumentState(doc.name,patchText(doc.current.text,edits));
    for(const path of doc.resourcePaths)copy.resourcePaths.add(path);
    return copy;
  });
  // Bindings are session data. Copies retain them for preview; rewritten files do not need them after reopening.
  documents.forEach((doc,i)=>{for(const [uri,target]of doc.bindings){const index=documents.indexOf(target as DocumentState);if(index>=0)copies[i].bindings.set(uri,copies[index]);}});
  return {documents:copies,changes};
}
export async function createDataPackage(documents:DocumentState[],attachments:Attachment[],extras:Record<string,string>={}):Promise<Uint8Array> {
  if(!documents.length || documents.length>LIMITS.files)throw new InputError('Ein Paket benötigt 1 bis 64 Dokumente.');
  if(documents.reduce((n,d)=>n+strToU8(d.current.text).length,0)>LIMITS.workspaceBytes)throw new InputError('JSON-Dokumente überschreiten 32 MiB.');
  if(attachments.length>LIMITS.attachments||attachments.reduce((n,a)=>n+a.bytes.length,0)>LIMITS.attachmentsBytes)throw new InputError('Anlagen überschreiten das Paketlimit.');
  const entries:Record<string,Uint8Array>=Object.create(null), names=new Set<string>();let total=0;
  const add=(path:string,bytes:Uint8Array):void=>{
    portablePath(path);const key=path.toLocaleLowerCase('en');if(names.has(key))throw new InputError('Doppelter Paketpfad: '+path);
    total+=bytes.length;if(bytes.length>LIMITS.attachmentBytes||total>112*1024*1024||names.size>=256)throw new InputError('Paket überschreitet 16 MiB je Eintrag, 112 MiB insgesamt oder 256 Einträge.');
    names.add(key);entries[path]=bytes;
  };
  const manifest:PackageManifest={format:'oscal-editor-package',version:1,documents:[],attachments:[]};
  for(const doc of documents){safeName(doc.name);const bytes=strToU8(doc.current.text);add(doc.name,bytes);manifest.documents.push({path:doc.name,sha256:await sha256(bytes)});}
  for(const a of attachments){if(a.bytes.length>LIMITS.attachmentBytes||await sha256(a.bytes)!==a.sha256)throw new InputError('Anlage ist zu groß oder ihre Prüfsumme stimmt nicht: '+a.name);add(a.path,a.bytes);manifest.attachments.push({path:a.path,name:a.name,mediaType:a.mediaType,sha256:a.sha256});}
  verifyResourceHashes(documents,attachments);
  for(const [path,value]of Object.entries(extras))add(path,strToU8(value));
  add('oscal-paket.json',strToU8(JSON.stringify(manifest,null,2)+'\n'));
  return zipSync(entries,{level:6});
}
export function boundedUnzip(bytes:Uint8Array):Map<string,Uint8Array> {
  if(bytes.length>112*1024*1024)throw new InputError('ZIP-Datei überschreitet das Paketlimit.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){end=i;break;}
  if(end<0||view.getUint16(end+4,true)||view.getUint16(end+6,true)||view.getUint16(end+8,true)!==view.getUint16(end+10,true)||view.getUint32(end+16,true)+view.getUint32(end+12,true)!==end)throw new InputError('ZIP-Verzeichnis ist unvollständig oder nicht unterstützt.');
  const entries=new Map<string,Uint8Array>(), names=new Set<string>();let total=0,count=0,finished=0,failure:Error|undefined;
  const unzip=new Unzip(file=>{
    try {
      portablePath(file.name);
      const name=file.name.toLocaleLowerCase('en');
      if(names.has(name)||++count>256)throw new InputError('ZIP enthält doppelte Pfade oder zu viele Einträge.');
      names.add(name);
      if(file.originalSize!==undefined&&file.originalSize>LIMITS.attachmentBytes)throw new InputError('ZIP-Eintrag überschreitet 16 MiB.');
      let length=0;const chunks:Uint8Array[]=[];
      file.ondata=(error,data,final)=>{
        if(failure)return;
        if(error){failure=error;file.terminate();return;}
        length+=data.length;total+=data.length;
        if(length>LIMITS.attachmentBytes||total>112*1024*1024){failure=new InputError('Entpackte Daten überschreiten das Größenlimit.');file.terminate();return;}
        chunks.push(data);
        if(final){const result=new Uint8Array(length);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}entries.set(file.name,result);finished++;}
      };
      file.start();
    }catch(e){failure=e instanceof Error?e:new Error(String(e));file.terminate();}
  });
  unzip.register(UnzipInflate);
  try{for(let offset=0;offset<bytes.length;offset+=65536){unzip.push(bytes.subarray(offset,offset+65536),offset+65536>=bytes.length);if(failure)throw failure;}}catch(e){throw new InputError('Paket konnte nicht entpackt werden: '+(e instanceof Error?e.message:String(e)));}
  if(failure)throw failure;
  if(!count||count!==finished||count!==view.getUint16(end+10,true))throw new InputError('ZIP-Datei ist unvollständig.');
  return entries;
}
export async function openDataPackage(bytes:Uint8Array):Promise<ImportedPackage> {
  const entries=boundedUnzip(bytes), raw=entries.get('oscal-paket.json');
  if(!raw||raw.length>256*1024)throw new InputError('Dieses ZIP enthält kein gültiges OSCAL-Datenpaket.');
  const decode=(b:Uint8Array):string=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b);
  const m=object(parseDocument(decode(raw)).value);
  if(m.format!=='oscal-editor-package'||m.version!==1||!Array.isArray(m.documents)||!Array.isArray(m.attachments))throw new InputError('Unbekanntes Paketformat.');
  if(!m.documents.length||m.documents.length>LIMITS.files||m.attachments.length>LIMITS.attachments)throw new InputError('Paket enthält zu viele Dateien.');
  const documents:{name:string;text:string}[]=[], attachments:Attachment[]=[], used=new Set<string>();let jsonBytes=0,attachmentBytes=0;
  async function content(item:ObjectValue):Promise<Uint8Array> {
    const path=portablePath(string(item.path)), data=entries.get(path);
    if(used.has(path.toLocaleLowerCase('en')))throw new InputError('Manifest enthält einen Eintrag mehrfach.');
    used.add(path.toLocaleLowerCase('en'));
    if(!data||!/^[a-f0-9]{64}$/.test(string(item.sha256))||await sha256(data)!==item.sha256)throw new InputError('Datei fehlt oder Prüfsumme stimmt nicht: '+path);
    return data;
  }
  for(const item of array(m.documents).map(object)) {
    const path=safeName(string(item.path)), data=await content(item);jsonBytes+=data.length;
    if(jsonBytes>LIMITS.workspaceBytes)throw new InputError('JSON-Dokumente überschreiten 32 MiB.');
    const text=decode(data);parseDocument(text);documents.push({name:path,text});
  }
  for(const item of array(m.attachments).map(object)) {
    const path=string(item.path);if(!path.startsWith('Anlagen/'))throw new InputError('Anlage außerhalb des Anlagenverzeichnisses.');
    const data=await content(item);attachmentBytes+=data.length;
    if(attachmentBytes>LIMITS.attachmentsBytes)throw new InputError('Anlagen überschreiten 64 MiB.');
    attachments.push({path,name:string(item.name)||path.split('/').pop()!,mediaType:string(item.mediaType)||'application/octet-stream',sha256:string(item.sha256),bytes:data});
  }
  verifyResourceHashes(documents.map(d=>new DocumentState(d.name,d.text)),attachments);
  return {documents,attachments};
}
function verifyResourceHashes(documents:DocumentState[],attachments:Attachment[]):void {
  for(const doc of documents)for(const entry of doc.current.entries) {
    if(entry.node.type!=='object'||!/\/rlinks\/\d+$/.test(entry.pointer))continue;
    const link=object(valueAt(doc.current.value,entry.pointer)), href=string(link.href);
    const attachment=attachments.find(a=>a.path===href||encodeURI(a.path)===href);
    if(!attachment)continue;
    for(const hash of array(link.hashes).map(object))if(string(hash.algorithm).toUpperCase()==='SHA-256'&&string(hash.value).toLowerCase()!==attachment.sha256)throw new InputError('OSCAL-Ressource und Anlage haben unterschiedliche Prüfsummen: '+doc.name+' · '+attachment.name);
  }
}
