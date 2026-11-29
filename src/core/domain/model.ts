import { modify, applyEdits, type JSONPath } from 'jsonc-parser';
import { DocumentState } from '../changes/state';
import { parseDocument, childPointer } from '../json/document';
import { InputError } from '../security/limits';
import { resolveReferences } from '../references/resolve';
import { detect } from '../oscal/detect';
import { isOscalName } from '../oscal/namespace';

export type ObjectValue = Record<string, unknown>;
export const object = (value: unknown): ObjectValue => value && typeof value === 'object' && !Array.isArray(value) ? value as ObjectValue : {};
export const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
export const string = (value: unknown): string => typeof value === 'string' ? value : '';
export function valueAt(value: unknown, path: string): unknown {
  for (const part of path.split('/').slice(1)) { const key = part.replace(/~1/g,'/').replace(/~0/g,'~'); value = Array.isArray(value) ? value[Number(key)] : object(value)[key]; }
  return value;
}
export const NS = 'urn:oscal-editor:organization:v1';
export const statuses: Record<string, string> = { 'not-assessed': 'Nicht bewertet', fulfilled: 'Erfüllt', partial: 'Teilweise erfüllt', 'not-fulfilled': 'Nicht erfüllt', 'not-applicable': 'Nicht anwendbar' };
export const relationships: Record<string, string> = { 'equivalent-to': 'Gleichwertig', 'equal-to': 'Identisch', 'subset-of': 'Quelle ist Teilmenge des Ziels', 'superset-of': 'Quelle umfasst das Ziel', 'intersects-with': 'Teilweise Überschneidung', 'no-relationship': 'Keine Beziehung' };
export interface Row { path: string; kind: 'control' | 'component' | 'requirement' | 'map'; id: string; title: string; group: string; description: string; status: string; owner: string; source: string; target: string; value: ObjectValue }
export function ownProperty(value: ObjectValue, name: string): string {
  return string(object(array(value.props).find(p => object(p).ns === NS && object(p).name === name)).value);
}
export function rows(state: Pick<DocumentState,'current' | 'identity'>): Row[] {
  const result: Row[] = [], root = object(state.current.value[state.identity.model]);
  const base = `/${state.identity.model}`;
  const add = (value: ObjectValue, path: string, kind: Row['kind'], group: string, source = '', target = '') => {
    const statement = array(value.parts).map(object).find(p => isOscalName(p,'statement'));
    result.push({ path, kind, value, id: string(value['control-id'] ?? value.id ?? value.uuid), title: string(value.title ?? value['control-id']), group,
      description: string(value.description ?? statement?.prose ?? value.remarks), status: kind === 'requirement' ? ownProperty(value, 'assessment-status') || 'not-assessed' : string(value.relationship ?? value.type), owner: ownProperty(value, 'responsible-team'), source, target });
  };
  const controls = (container: ObjectValue, path: string, group: string) => {
    array(container.controls).forEach((v,i) => { const p = `${path}/controls/${i}`; add(object(v),p,'control',group); controls(object(v),p,group); });
    array(container.groups).forEach((v,i) => { const g = object(v); controls(g,`${path}/groups/${i}`,[group,string(g.title ?? g.id)].filter(Boolean).join(' / ')); });
  };
  if (state.identity.model === 'catalog') controls(root,base,'Ohne Gruppe');
  if (state.identity.model === 'component-definition') array(root.components).forEach((v,i) => {
    const component = object(v), p = `${base}/components/${i}`;
    add(component,p,'component',string(component.type));
    array(component['control-implementations']).forEach((ci,j) => {
      const implementation = object(ci);
      array(implementation['implemented-requirements']).forEach((r,k) => add(object(r),`${p}/control-implementations/${j}/implemented-requirements/${k}`,'requirement',string(component.title),string(implementation.source)));
    });
  });
  if (state.identity.model === 'mapping-collection') {
    const collections = Array.isArray(root.mappings) ? root.mappings : root.mappings ? [root.mappings] : [];
    collections.forEach((v,i) => {
      const mapping = object(v), p = `${base}/mappings${Array.isArray(root.mappings) ? `/${i}` : ''}`;
      array(mapping.maps).forEach((m,j) => {
        const map = object(m), ids = (key: string) => array(map[key]).map(x => string(object(x)['id-ref'])).join(', ');
        add(map,`${p}/maps/${j}`,'map',`${string(object(mapping['source-resource']).href)} → ${string(object(mapping['target-resource']).href)}`,ids('sources'),ids('targets'));
      });
    });
  }
  return result;
}

export interface Change { path: string; value: unknown }
// Modify only the explicitly selected properties. Unknown content and numeric tokens elsewhere stay byte-identical.
export function patchText(text: string, changes: Change[]): string {
  for (const change of changes) {
    const doc = parseDocument(text), path: JSONPath = []; let pointer = '';
    for (const encoded of change.path.split('/').slice(1)) {
      const key = encoded.replace(/~1/g,'/').replace(/~0/g,'~');
      path.push(doc.nodes.get(pointer)?.type === 'array' ? Number(key) : key);
      pointer = childPointer(pointer,key);
    }
    text = applyEdits(text,modify(text,path,change.value,{ formattingOptions: { insertSpaces: true, tabSize: 2, eol: text.includes('\r\n') ? '\r\n' : '\n' } }));
  }
  return text;
}
export function update(state: DocumentState, changes: Change[], label: string): void { state.applyText(patchText(state.current.text,changes),label); }
export function append(state: DocumentState, path: string, value: unknown): void {
  const current = state.current.nodes.get(path);
  update(state,[{path: current?.type === 'array' ? `${path}/-1` : path, value: current?.type === 'array' ? value : [value]}],'Eintrag ergänzt');
}
export function uuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16)); bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes,b => b.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
export function required(value: string, name: string): string { if (!value.trim()) throw new InputError(`${name} ist erforderlich.`); return value.trim(); }
export function token(value: string, name = 'Kennung'): string { const result = required(value,name); if (/\s/.test(result)) throw new InputError(`${name} darf keine Leerzeichen enthalten.`); return result; }
export function control(id: string, title: string, description: string): ObjectValue {
  return { id: token(id), title: required(title,'Titel der Anforderung'), parts: [{ name: 'statement', prose: required(description,'Anforderungstext') }] };
}
export function component(title: string, type: string, description: string): ObjectValue {
  return { uuid: uuid(), type: token(type,'Komponententyp'), title: required(title,'Komponentenname'), description: required(description,'Beschreibung') };
}
export function mappingEntry(source: string, target: string, relationship: string, reason: string): ObjectValue {
  if (!Object.prototype.hasOwnProperty.call(relationships,relationship)) throw new InputError('Bitte eine Beziehung auswählen.');
  const subjects = (ids: string) => [...new Set(required(ids,'Anforderungskennungen').split(/[,\s]+/))].filter(Boolean).map(id => ({ type: 'control', 'id-ref': token(id) }));
  return { uuid: uuid(), relationship, sources: subjects(source), targets: subjects(target), remarks: required(reason,'Begründung der Zuordnung') };
}
export interface Creation { kind: 'catalog' | 'component-definition' | 'mapping-collection'; title: string; version: string; organization: string; name: string; description: string; group: string; controlId: string; type: string; catalog?: DocumentState; selectedIds: string; source: string; target: string; sourceId: string; targetId: string; relationship: string; rationale: string }
export function createDocument(input: Creation): string {
  const metadata: ObjectValue = { title: required(input.title,'Dokumenttitel'), 'last-modified': new Date().toISOString(), version: required(input.version,'Dokumentversion'), 'oscal-version': '1.2.3' };
  if (input.organization.trim()) metadata.parties = [{ uuid: uuid(), type: 'organization', name: input.organization.trim() }];
  const root: ObjectValue = { uuid: uuid(), metadata };
  if (input.kind === 'catalog') {
    const initial = control(input.controlId,input.name,input.description);
    if (input.group.trim()) root.groups = [{ id: 'group-1', title: input.group.trim(), controls: [initial] }]; else root.controls = [initial];
  } else if (input.kind === 'component-definition') {
    const initial = component(input.name,input.type,input.description);
    if (input.catalog) {
      const all = rows(input.catalog).filter(r => r.kind === 'control');
      const ids = input.selectedIds.trim() ? new Set(input.selectedIds.split(/[,\s]+/).filter(Boolean)) : new Set(all.map(r => r.id));
      if (!ids.size || [...ids].some(id => all.filter(r => r.id === id).length !== 1)) throw new InputError('Die Auswahl muss eindeutige Kennungen aus dem geöffneten Katalog enthalten.');
      initial['control-implementations'] = [{ uuid: uuid(), source: encodeURIComponent(input.catalog.name), description: `Anwendung des Katalogs ${String(object(input.catalog.current.value.catalog).metadata ? object(object(input.catalog.current.value.catalog).metadata).title : input.catalog.name)} auf ${input.name}.`,
        'implemented-requirements': all.filter(r => ids.has(r.id)).map(r => ({ uuid: uuid(), 'control-id': r.id, description: 'Umsetzung noch nicht dokumentiert.', props: [{ name: 'assessment-status', ns: NS, value: 'not-assessed' }] })) }];
    }
    root.components = [initial];
  } else {
    root.provenance = { method: 'human', 'matching-rationale': 'semantic', status: 'draft', 'mapping-description': required(input.description,'Zweck des Mappings') };
    root.mappings = [{ uuid: uuid(), 'source-resource': { type: 'catalog', href: required(input.source,'Quellkatalog') }, 'target-resource': { type: 'catalog', href: required(input.target,'Zielkatalog') }, maps: [mappingEntry(input.sourceId,input.targetId,input.relationship,input.rationale)] }];
  }
  return JSON.stringify({ [input.kind]: root },null,2) + '\n';
}
export interface Assessment { status: string; description: string; reason: string; owner: string; evidence: string; remarks: string }
export function applyCatalog(state: DocumentState, componentPath: string, catalog: DocumentState, idsText: string): void {
  const catalogRows = rows(catalog), selected = idsText.trim() ? new Set(idsText.split(/[,\s]+/).filter(Boolean)) : new Set(catalogRows.map(r => r.id));
  if (!selected.size || [...selected].some(id => catalogRows.filter(r => r.id === id).length !== 1)) throw new InputError('Bitte eindeutige Anforderungskennungen des ausgewählten Katalogs verwenden.');
  const source = encodeURIComponent(catalog.name), componentValue = object(valueAt(state.current.value,componentPath));
  const implementations = array(componentValue['control-implementations']);
  const matches = implementations.map((v,i) => ({ v:object(v),i })).filter(x => x.v.source === source || x.v.source === catalog.name);
  if (matches.length > 1) throw new InputError('Mehrere Umsetzungsblöcke für diesen Katalog. Bitte zuerst den gewünschten Bereich in der Struktur auswählen.');
  const existing = matches[0];
  const used = new Set(array(existing?.v['implemented-requirements']).map(r => string(object(r)['control-id'])));
  const additions = catalogRows.filter(r => selected.has(r.id) && !used.has(r.id)).map(r => ({uuid:uuid(),'control-id':r.id,description:'Umsetzung noch nicht dokumentiert.',props:[{name:'assessment-status',ns:NS,value:'not-assessed'}]}));
  if (!additions.length) throw new InputError('Diese Anforderungen sind bereits enthalten.');
  if (existing) {
    const path = `${componentPath}/control-implementations/${existing.i}/implemented-requirements`;
    update(state,additions.map(v => ({path:`${path}/-1`,value:v})),'Anforderungen ergänzt');
  } else append(state,`${componentPath}/control-implementations`,{uuid:uuid(),source,description:`Anwendung von ${catalog.name}.`,'implemented-requirements':additions});
}
export function assess(state: DocumentState, row: Row, values: Assessment): void {
  if (row.kind !== 'requirement' || !Object.prototype.hasOwnProperty.call(statuses,values.status)) throw new InputError('Ungültige Bewertung.');
  if (values.status !== 'not-assessed') { required(values.reason,'Begründung'); required(values.description,'Umsetzungsbeschreibung'); }
  const edits: Change[] = [{ path: `${row.path}/description`, value: values.description.trim() || 'Umsetzung noch nicht dokumentiert.' },{ path: `${row.path}/remarks`, value: values.remarks || undefined }];
  let text = patchText(state.current.text,edits);
  for (const [name,value] of Object.entries({ 'assessment-status': values.status, 'assessment-reason': values.reason, 'responsible-team': values.owner, evidence: values.evidence })) {
    const entry = valueAt(parseDocument(text).value,row.path);
    const existing = array(object(entry).props), matching = existing.map((p,i) => ({p:object(p),i})).filter(x => x.p.ns === NS && x.p.name === name);
    if (matching.length > 1) throw new InputError(`Eigenschaft ${name} ist mehrfach vorhanden. Bitte zuerst in der Struktur klären.`);
    const index = matching[0]?.i;
    if (index !== undefined) {
      if(value) text = patchText(text,[{path:`${row.path}/props/${index}/value`,value}]);
      else if(Object.keys(matching[0].p).some(key => !['name','ns','value'].includes(key))) text = patchText(text,[{path:`${row.path}/props/${index}/value`,value}]);
      else text = patchText(text,[{path:`${row.path}/props/${index}`,value:undefined}]);
    }
    else if (value) text = patchText(text,[{path:existing.length ? `${row.path}/props/-1` : `${row.path}/props`, value: existing.length ? { name, ns:NS, value } : [{ name, ns:NS, value }]}]);
  }
  state.applyText(text,'Umsetzungsbewertung übernommen');
}
export function safeName(name: string): string {
  if (!/^[^<>:"/\\|?*\u0000-\u001f]+\.json$/i.test(name) || /[. ]\.json$/i.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(name) || name.length > 180) throw new InputError('Dateiname muss eine einfache, gültige JSON-Datei ohne Pfad sein.');
  return name;
}
export function assessmentCsv(state: DocumentState, workspace: DocumentState[] = [state]): string {
  const cell = (v: string) => `"${(/^[\s]*[=+@\-]/.test(v) ? "'" + v : v).replace(/"/g,'""')}"`;
  const root = object(state.current.value[state.identity.model]), metadata = object(root.metadata);
  const context = [state.name,string(root.uuid),string(metadata.title),string(metadata.version),string(metadata['last-modified']),array(metadata.parties).map(object).filter(p => p.type === 'organization').map(p => string(p.name)).join('; ')];
  const references=new Map(resolveReferences(state,workspace).map(r => [r.pointer,r]));
  const cached=new Map<object,Map<string,Row[]>>();
  const sourceText=(row:Row):string[] => {
    const reference=references.get(row.path.replace(/\/implemented-requirements\/\d+$/,'/source'));
    if(reference?.status!=='resolved' || !reference.targetDocument)return ['Katalog nicht eindeutig geöffnet',''];
    const doc=reference.targetDocument;
    let index=cached.get(doc.current);
    if(!index) { index=new Map(); for(const r of rows({current:doc.current,identity:detect(doc.current)})) if(r.kind==='control')index.set(r.id,[...(index.get(r.id)||[]),r]); cached.set(doc.current,index); }
    const matches=index.get(row.id)||[];
    return matches.length===1 ? [matches[0].title,matches[0].description] : ['Anforderung nicht eindeutig gefunden',''];
  };
  const data = [['Dokumentdatei','Dokument-UUID','Dokumenttitel','Dokumentversion','Dokumentdatum','Organisation','Katalog','Komponente','Geltungsbereich','Anforderung','Anforderungstitel','Soll-Anforderungstext','Status','IST-Umsetzung','Begründung','Verantwortlich','Nachweise','Bemerkungen'],...rows(state).filter(r => r.kind === 'requirement').map(r => [...context,r.source,r.group,string(object(valueAt(state.current.value,r.path.split('/control-implementations/')[0])).description),r.id,...sourceText(r),statuses[r.status] || r.status,r.description,ownProperty(r.value,'assessment-reason'),r.owner,ownProperty(r.value,'evidence'),string(r.value.remarks)])];
  return '\ufeff' + data.map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
