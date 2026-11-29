import { validators } from '../../generated/registry';
import { detect } from '../oscal/detect';
import { childPointer, type ParsedDocument } from '../json/document';
import { validUuid } from '../security/limits';
import { resolveReferences, referenceCycles, type WorkspaceDocument } from '../references/resolve';
import { rows, array, object, string, valueAt, ownProperty, statuses, NS } from '../domain/model';

export interface Issue { severity: 'error' | 'warning' | 'info'; source: 'schema' | 'semantic' | 'reference'; pointer: string; message: string }
interface SchemaError { keyword: string; instancePath: string; params: Record<string, string>; message?: string }
interface Validator { (data: unknown): boolean; errors?: SchemaError[] }
const messages: Record<string, string> = { required: 'Pflichtfeld fehlt', additionalProperties: 'Feld ist in dieser Schemafassung nicht vorgesehen; bleibt erhalten', type: 'Datentyp passt nicht', pattern: 'Wert entspricht nicht dem vorgeschriebenen Format', format: 'Ungültiges Format', enum: 'Wert ist hier nicht zulässig', minItems: 'Mindestens ein Eintrag erforderlich', minLength: 'Text ist zu kurz' };

export function validateSchema(doc: ParsedDocument): Issue[] {
  const identity = detect(doc);
  if (!identity.supported) return [{ severity: 'warning', source: 'schema', pointer: '', message: 'Kein exaktes Schema für Modell und Version gebündelt. Nur-Lesen-Modus; keine Migration.' }];
  if (doc.unsafeNumbers.length) return doc.unsafeNumbers.map(pointer => ({ severity: 'warning', source: 'schema', pointer, message: 'Zahl nicht verlustfrei als JavaScript-Zahl darstellbar. Original bleibt erhalten; keine Schemaprüfung.' }));
  const validator = validators[`${identity.version}/${identity.model}`] as Validator;
  validator(doc.value);
  return (validator.errors ?? []).slice(0, 200).map(error => {
    const field = error.params.missingProperty ?? error.params.additionalProperty;
    return { severity: 'error', source: 'schema', pointer: field ? childPointer(error.instancePath, field) : error.instancePath, message: `${messages[error.keyword] ?? 'Schemaanforderung nicht erfüllt'} (${error.keyword})` };
  });
}

export function validateDocument(source: WorkspaceDocument, workspace: WorkspaceDocument[]): Issue[] {
  const issues = validateSchema(source.current);
  const uuids = new Map<string, string>();
  for (const e of source.current.entries) {
    if (e.key === 'uuid' && e.node.type === 'string') {
      const id = String(e.node.value).toLowerCase();
      if (!validUuid(id)) issues.push({ severity: 'error', source: 'semantic', pointer: e.pointer, message: 'UUID hat kein gültiges Format.' });
      if (uuids.has(id)) issues.push({ severity: 'error', source: 'semantic', pointer: e.pointer, message: `UUID mehrfach vorhanden: ${uuids.get(id)}` });
      uuids.set(id, e.pointer);
    }
  }
  const labels = { missing: 'Ziel nicht unter den ausgewählten Dateien gefunden', ambiguous: 'Referenz ist mehrdeutig', external: 'Externe Referenz; wird nicht geöffnet oder abgerufen', blocked: 'Unzulässiges Linkformat; bleibt inaktiv' };
  const references = resolveReferences(source, workspace);
  const referenceIndex = new Map(references.map(r => [r.pointer,r]));
  const subjects = new WeakMap<ParsedDocument,Map<string,number>>();
  function subjectCount(doc: ParsedDocument, type: string, id: string): number {
    let index=subjects.get(doc);
    if(!index) { index=new Map(); for(const e of doc.entries) { if(e.key!=='id' || e.node.type!=='string')continue; const kind=/\/controls\/\d+\/id$/.test(e.pointer) ? 'control' : /\/parts\/\d+\/id$/.test(e.pointer) ? 'statement' : ''; if(kind) { const key=`${kind}:${String(e.node.value)}`; index.set(key,(index.get(key)||0)+1); } } subjects.set(doc,index); }
    return index.get(`${type}:${id}`) || 0;
  }
  for (const r of references) {
    if (r.status !== 'resolved') issues.push({ severity: r.status === 'external' ? 'info' : 'warning', source: 'reference', pointer: r.pointer, message: labels[r.status] });
  }
  const model = detect(source.current), entries = rows({current:source.current,identity:model});
  if(model.model==='system-security-plan') {
    const root=object(source.current.value[model.model]), seen=new Set<string>();
    array(object(root['control-implementation'])['implemented-requirements']).map(object).forEach((entry,index)=>{
      const path='/system-security-plan/control-implementation/implemented-requirements/'+index,id=string(entry['control-id']);
      if(seen.has(id))issues.push({severity:'error',source:'semantic',pointer:path+'/control-id',message:'Mehrere Gesamtbewertungen für dieselbe Anforderung.'});seen.add(id);
      const status=ownProperty(entry,'assessment-status'), properties=array(entry.props).map(object).filter(p=>p.ns===NS), names=properties.map(p=>string(p.name));
      if(new Set(names).size!==names.length)issues.push({severity:'error',source:'semantic',pointer:path+'/props',message:'Mehrdeutige Organisationseigenschaften.'});
      if(status&&!Object.prototype.hasOwnProperty.call(statuses,status))issues.push({severity:'warning',source:'semantic',pointer:path+'/props',message:'Unbekannter Gesamtstatus.'});
      if(status&&status!=='not-assessed'&&!ownProperty(entry,'assessment-reason').trim())issues.push({severity:'warning',source:'semantic',pointer:path+'/props',message:'Gesamtbewertung ohne Begründung.'});
    });
  }
  for(const r of references)if(['control-id','target-id','statement-id','objective-id'].includes(r.pointer.split('/').pop()||'')&&r.status!=='resolved')issues.push({severity:'error',source:'reference',pointer:r.pointer,message:'Anforderung oder Prüfziel fehlt im geltenden Anforderungssatz oder ist mehrdeutig.'});
  const controls = new Map<string,string>();
  for (const row of entries) {
    if (row.kind === 'control') {
      if (controls.has(row.id)) issues.push({severity:'error',source:'semantic',pointer:`${row.path}/id`,message:`Anforderungskennung mehrfach vorhanden: ${row.id}`});
      controls.set(row.id,row.path);
    }
    if (row.kind === 'requirement') {
      const path = row.path.replace(/\/implemented-requirements\/\d+$/,'/source'), reference = referenceIndex.get(path);
      if (reference?.status === 'resolved' && reference.targetDocument) {
        const target = reference.targetDocument, targetModel=detect(target.current);
        if (targetModel.model === 'catalog') {
          if(subjectCount(target.current,'control',row.id)!==1)issues.push({severity:'error',source:'reference',pointer:`${row.path}/control-id`,message:`Anforderung ${row.id} im gewählten Katalog fehlt oder ist mehrdeutig.`});
        }
      }
      const props=array(row.value.props).map(object).filter(p => p.ns === NS), seen=new Set<string>();
      for (const prop of props) { const name=string(prop.name); if(seen.has(name))issues.push({severity:'warning',source:'semantic',pointer:`${row.path}/props`,message:`Organisationseigenschaft ${name} mehrfach vorhanden.`}); seen.add(name); }
      const status=ownProperty(row.value,'assessment-status');
      if(status && !Object.prototype.hasOwnProperty.call(statuses,status))issues.push({severity:'warning',source:'semantic',pointer:`${row.path}/props`,message:'Unbekannter organisationsspezifischer Bewertungsstatus.'});
      if(status && status!=='not-assessed' && !ownProperty(row.value,'assessment-reason').trim())issues.push({severity:'warning',source:'semantic',pointer:`${row.path}/props`,message:'Bewertete Anforderung ohne Begründung.'});
    }
    if (row.kind === 'map') {
      const parent=row.path.replace(/\/maps\/\d+$/,'');
      for (const [side,resource] of [['sources','source-resource'],['targets','target-resource']] as const) {
        const reference=referenceIndex.get(`${parent}/${resource}/href`);
        if(reference?.status!=='resolved' || !reference.targetDocument)continue;
        const target=reference.targetDocument;
        array(row.value[side]).map(object).forEach((item,i) => {
          if(subjectCount(target.current,string(item.type),string(item['id-ref']))!==1)issues.push({severity:'error',source:'reference',pointer:`${row.path}/${side}/${i}/id-ref`,message:`Mappingziel ${string(item['id-ref'])} fehlt oder ist mehrdeutig im ausgewählten Dokument.`});
        });
      }
      const mapping=object(valueAt(source.current.value,parent));
      if (!string(row.value.remarks) && !string(mapping['mapping-description'])) issues.push({severity:'info',source:'semantic',pointer:row.path,message:'Die fachliche Begründung der Zuordnung ist noch zu dokumentieren.'});
    }
  }
  for (const cycle of referenceCycles(workspace)) issues.push({ severity: 'warning', source: 'reference', pointer: '', message: `Referenzzyklus: ${cycle.join(' → ')}` });
  return issues;
}
