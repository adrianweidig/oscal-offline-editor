import { parseDocument, tokenText, type ParsedDocument } from '../json/document';
import { detect, type Detection } from '../oscal/detect';
import { InputError, LIMITS } from '../security/limits';
import type { WorkspaceDocument } from '../references/resolve';

interface Revision { offset: number; before: string; after: string; label: string }
export class DocumentState {
  readonly bindings = new Map<string, WorkspaceDocument>();
  readonly resourcePaths = new Set<string>();
  readonly original: ParsedDocument;
  current: ParsedDocument;
  readonly identity: Detection;
  private locked = true;
  private undoStack: Revision[] = [];
  private redoStack: Revision[] = [];
  lastExport = '';
  constructor(readonly name: string, text: string, private capacityCheck?: (text: string, state: DocumentState) => void, readonly isNew = false) {
    this.current = parseDocument(text);
    this.original = this.current;
    this.identity = detect(this.current);
    this.lastExport = isNew ? '' : text;
    this.locked = !isNew;
  }
  get forcedReadOnly(): boolean { return !this.identity.supported || this.current.unsafeNumbers.length > 0; }
  get readOnly(): boolean { return this.locked || this.forcedReadOnly; }
  get dirty(): boolean { return this.current.text !== this.lastExport; }
  get changed(): boolean { return this.current.text !== this.original.text; }
  get canUndo(): boolean { return !this.readOnly && this.undoStack.length > 0; }
  get canRedo(): boolean { return !this.readOnly && this.redoStack.length > 0; }
  setReadOnly(value: boolean): void {
    if (!value && this.forcedReadOnly) throw new InputError('Modell, Version oder Zahlenbereich erlaubt nur Lesen.');
    this.locked = value;
  }
  applyText(text: string, label = 'Roh-JSON übernommen'): void {
    if (this.readOnly) throw new InputError('Dokument ist schreibgeschützt.');
    if (text === this.current.text) return;
    this.capacityCheck?.(text, this);
    const next = parseDocument(text);
    const nextIdentity = detect(next);
    if (nextIdentity.model !== this.identity.model || nextIdentity.version !== this.identity.version)
      throw new InputError('Modell und OSCAL-Version dürfen nicht durch eine Bearbeitung migriert werden.');
    if (next.unsafeNumbers.length) throw new InputError('Nicht exakt darstellbare Zahl. Änderung wurde nicht übernommen.', next.unsafeNumbers[0]);
    const old = this.current.text;
    let start = 0, end = 0;
    while (start < Math.min(old.length, text.length) && old[start] === text[start]) start++;
    while (end < Math.min(old.length, text.length) - start && old[old.length - end - 1] === text[text.length - end - 1]) end++;
    const revision = { offset: start, before: old.slice(start, old.length - end), after: text.slice(start, text.length - end), label };
    if (2 * (revision.before.length + revision.after.length) > LIMITS.historyBytes) throw new InputError('Einzeländerung überschreitet das Undo-Budget. Bitte Änderungen aufteilen.');
    this.undoStack.push(revision);
    while (this.undoStack.length > LIMITS.historyEntries || this.undoStack.reduce((n,r) => n + 2 * (r.before.length + r.after.length), 0) > LIMITS.historyBytes) this.undoStack.shift();
    this.redoStack = [];
    this.current = next;
  }
  replaceScalar(pointer: string, value: string | number | boolean | null): void {
    const node = this.current.nodes.get(pointer);
    if (!node || node.type === 'object' || node.type === 'array') throw new InputError('Bitte einen skalaren Wert auswählen.', pointer);
    if (typeof value === 'number' && !Number.isFinite(value)) throw new InputError('Ungültige Zahl.', pointer);
    const replacement = JSON.stringify(value);
    this.applyText(this.current.text.slice(0, node.offset) + replacement + this.current.text.slice(node.offset + node.length), pointer);
  }
  replaceScalarToken(pointer: string, token: string): void {
    const node = this.current.nodes.get(pointer);
    if (!node || node.type === 'object' || node.type === 'array') throw new InputError('Skalares Feld erforderlich.', pointer);
    const scalar = parseDocument(`{"value":${token}}`);
    if (scalar.tree.children?.length !== 1 || scalar.nodes.get('/value')?.type !== node.type)
      throw new InputError('Genau ein skalarer Wert desselben Datentyps ist erforderlich.', pointer);
    const next = this.current.text.slice(0, node.offset) + token + this.current.text.slice(node.offset + node.length);
    const parsed = parseDocument(next);
    if (parsed.nodes.get(pointer)?.type !== node.type) throw new InputError('Der Datentyp muss erhalten bleiben.', pointer);
    this.applyText(next, pointer);
  }
  undo(): void {
    if (!this.canUndo) return;
    const revision = this.undoStack[this.undoStack.length - 1];
    const next = this.current.text.slice(0, revision.offset) + revision.before + this.current.text.slice(revision.offset + revision.after.length);
    this.capacityCheck?.(next, this);
    this.current = parseDocument(next);
    this.undoStack.pop();
    this.redoStack.push(revision);
  }
  redo(): void {
    if (!this.canRedo) return;
    const revision = this.redoStack[this.redoStack.length - 1];
    const next = this.current.text.slice(0, revision.offset) + revision.after + this.current.text.slice(revision.offset + revision.before.length);
    this.capacityCheck?.(next, this);
    this.current = parseDocument(next);
    this.redoStack.pop();
    this.undoStack.push(revision);
  }
  exportText(): string { return this.current.text; }
  markExported(): void { this.lastExport = this.current.text; }
}

export interface Difference { pointer: string; before: string; after: string }
export function differences(before: ParsedDocument, after: ParsedDocument): Difference[] {
  const out: Difference[] = [];
  const paths = new Set([...before.nodes.keys(), ...after.nodes.keys()]);
  for (const pointer of paths) {
    const a = before.nodes.get(pointer), b = after.nodes.get(pointer);
    if (a && b && a.type === b.type && (a.type === 'object' || a.type === 'array')) continue;
    const av = a ? tokenText(before, pointer) : '(nicht vorhanden)';
    const bv = b ? tokenText(after, pointer) : '(nicht vorhanden)';
    if (av !== bv) out.push({ pointer, before: av, after: bv });
  }
  if (!out.length && before.text !== after.text) out.push({ pointer: '', before: 'Ursprüngliche Formatierung', after: 'Formatierung oder Objektschlüsselreihenfolge geändert' });
  return out;
}

export function exportName(name: string): string {
  return name.replace(/\.json$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 160) + '-bearbeitet.json';
}
