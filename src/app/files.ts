import { checkFile, InputError } from '../core/security/limits';
import { zipSync, strToU8 } from 'fflate';
import type { DocumentState } from '../core/changes/state';
import { safeName, assessmentCsv, rows } from '../core/domain/model';
export async function readFile(file: File): Promise<string> {
  checkFile(file.name, file.size);
  const bytes = await readBytes(file);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch { throw new InputError('Datei ist kein gültiges UTF-8.'); }
}
export async function readBytes(file:File):Promise<Uint8Array> {
  const bytes=await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new InputError('Datei konnte nicht gelesen werden.'));
    reader.readAsArrayBuffer(file);
  });
  return new Uint8Array(bytes);
}
function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export function download(text: string, name: string, type='application/json;charset=utf-8'): void { saveBlob(new Blob([text],{type}),name); }
export function downloadBytes(bytes:Uint8Array,name:string,type='application/octet-stream'):void {saveBlob(new Blob([bytes as Uint8Array<ArrayBuffer>],{type}),name);}
export function downloadPackage(documents: DocumentState[]): void {
  if (!documents.length) throw new InputError('Wählen Sie mindestens ein Dokument.');
  const entries:Record<string,Uint8Array> = {}, names=new Set<string>();
  for (const doc of documents) {
    safeName(doc.name); const key=doc.name.toLowerCase();
    if (names.has(key)) throw new InputError('Gleichnamige Dateien können nicht gemeinsam exportiert werden. Wählen Sie die richtige Fassung aus.');
    names.add(key); entries[doc.name]=strToU8(doc.exportText());
    if (rows(doc).some(r => r.kind === 'requirement')) entries[doc.name.replace(/\.json$/i,'') + '-bewertung.csv']=strToU8(assessmentCsv(doc,documents));
  }
  const data=zipSync(entries,{level:6}); saveBlob(new Blob([data as Uint8Array<ArrayBuffer>],{type:'application/zip'}),'oscal-dokumente.zip');
}
