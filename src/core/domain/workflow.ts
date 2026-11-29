import { formSchemas } from '../../generated/form-schemas';
import { array, object, string, uuid, NS, statuses, required, update, patchText, valueAt, type ObjectValue, type Change } from './model';
import { resolveUri, type WorkspaceDocument } from '../references/resolve';
import { DocumentState } from '../changes/state';
import { parseDocument } from '../json/document';
import { validateSchema } from '../validation/validate';
import { resolveProfile, catalogControls } from './profile';

export type ModelName = 'catalog'|'profile'|'component-definition'|'system-security-plan'|'assessment-plan'|'assessment-results'|'plan-of-action-and-milestones'|'mapping-collection';
export interface FieldSchema { type?:string; enum?:unknown[]; properties?:Record<string,FieldSchema>; items?:FieldSchema; required?:string[]; format?:string; $ref?:string; anyOf?:FieldSchema[]; allOf?:FieldSchema[]; minItems?:number }
export function expandSchema(model:string,schema:FieldSchema,depth=0):FieldSchema {
  if(depth>16)return {};
  let result:FieldSchema={...schema};delete result.$ref;delete result.anyOf;delete result.allOf;
  if(schema.$ref) {
    const definitions=object(object(formSchemas[model]).definitions);
    result={...expandSchema(model,object(definitions[schema.$ref.split('/').pop()!]) as FieldSchema,depth+1),...result};
  }
  for(const {branch,all}of [...(schema.allOf||[]).map(branch=>({branch,all:true})),...(schema.anyOf||[]).map(branch=>({branch,all:false}))]) {
    const expanded=expandSchema(model,branch,depth+1);
    const required=result.required;
    result={...expanded,...result,properties:{...expanded.properties,...result.properties},enum:[...new Set([...result.enum||[],...expanded.enum||[]])]};
    if(all)result.required=[...new Set([...required||[],...expanded.required||[]])];
    else if(required)result.required=required;else delete result.required;
  }
  if(!Object.keys(result.properties||{}).length)delete result.properties;
  if(!result.enum?.length)delete result.enum;
  return result;
}
export function schemaAt(model:string,path:string):FieldSchema {
  let schema=object(formSchemas[model]) as FieldSchema;
  for(const key of path.split('/').slice(1)) {
    schema=expandSchema(model,schema);
    schema=schema.type==='array' ? schema.items||{} : schema.properties?.[key.replace(/~1/g,'/').replace(/~0/g,'~')]||{};
  }
  return expandSchema(model,schema);
}
export function blankValue(model:string,schema:FieldSchema,key='',depth=0):unknown {
  if(depth>10)return '';
  const s=expandSchema(model,schema);
  if(key==='uuid')return uuid();
  if(s.type==='array')return Array.from({length:Math.min(1,s.minItems||0)},()=>blankValue(model,s.items||{},key,depth+1));
  if(s.type==='object'||s.properties) {
    const v:ObjectValue={};for(const k of s.required||[])v[k]=blankValue(model,s.properties?.[k]||{},k,depth+1);return v;
  }
  if(s.type==='boolean')return false;if(s.type==='integer'||s.type==='number')return 0;
  return '';
}
export function entityChanges(before:unknown,after:unknown,path:string):Change[] {
  if(JSON.stringify(before)===JSON.stringify(after))return [];
  if(before && after && !Array.isArray(before) && !Array.isArray(after) && typeof before==='object' && typeof after==='object') {
    return [...new Set([...Object.keys(object(before)),...Object.keys(object(after))])].flatMap(k=>entityChanges(object(before)[k],object(after)[k],path+'/'+k.replace(/~/g,'~0').replace(/\//g,'~1')));
  }
  return [{path,value:after}];
}
export function saveEntity(state:DocumentState,path:string,value:unknown):void {
  const changes=entityChanges(valueAt(state.current.value,path),value,path);
  if(!changes.length)return;
  const text=patchText(state.current.text,changes), parsed=parseDocument(text);
  validateEdited(state.current,parsed);
  state.applyText(text,'Fachliche Angaben übernommen');
}
/** Unknown existing members are retained in the document, but omitted from a validation-only copy. */
export function validateEdited(before:ReturnType<typeof parseDocument>,after:ReturnType<typeof parseDocument>):void {
  let candidate=after;
  for(let pass=0;pass<200;pass++) {
    const invalid=validateSchema(candidate).filter(i=>i.severity==='error');
    if(!invalid.length)return;
    const issue=invalid[0];
    if(issue.message.includes('(additionalProperties)')&&before.nodes.has(issue.pointer)&&JSON.stringify(valueAt(before.value,issue.pointer))===JSON.stringify(valueAt(after.value,issue.pointer))) {
      candidate=parseDocument(patchText(candidate.text,[{path:issue.pointer,value:undefined}]));
    }else throw new Error('Angaben prüfen: '+issue.pointer+' – '+issue.message);
  }
  throw new Error('Zu viele Schemaabweichungen für eine gezielte Formularänderung.');
}
export function ownProps(value:ObjectValue,values:Record<string,string>):ObjectValue {
  const out=JSON.parse(JSON.stringify(value)) as ObjectValue;
  const props=array(out.props).map(object);
  for(const [name,value]of Object.entries(values)) {
    const found=props.filter(p=>p.ns===NS&&p.name===name);
    if(found.length>1)throw new Error('Mehrdeutige Organisationseigenschaft: '+name);
    if(found[0])found[0].value=value;
    else if(value)props.push({ns:NS,name,value});
  }
  if(props.length)out.props=props;return out;
}
export interface WorkflowInput { kind:ModelName; title:string; version:string; organization:string; description:string; name:string; source?:WorkspaceDocument; ids?:string[] }
export function workflowDocument(input:WorkflowInput,workspace:WorkspaceDocument[]):ObjectValue {
  const metadata:ObjectValue={title:required(input.title,'Dokumenttitel'),version:required(input.version,'Dokumentversion'),'oscal-version':'1.2.3','last-modified':new Date().toISOString()};
  if(input.organization.trim())metadata.parties=[{uuid:uuid(),type:'organization',name:input.organization.trim()}];
  const root:ObjectValue={uuid:uuid(),metadata}, kind=input.kind, href=input.source?encodeURIComponent(input.source.name):'';
  if(kind==='profile') {
    if(!input.source)throw new Error('Bitte einen Katalog oder ein Profil auswählen.');
    root.imports=[{href,...(input.ids?.length?{'include-controls':[{'with-ids':input.ids}]}:{'include-all':{}})}];root.merge={'as-is':true};
  } else if(kind==='system-security-plan') {
    if(!input.source)throw new Error('Bitte die Anforderungsgrundlage auswählen.');
    const result=resolveProfile(input.source,workspace);
    if(!result.complete||!result.catalog)throw new Error(result.issues.join(' '));
    const entries=catalogControls(object(result.catalog.current.value.catalog));
    if(!entries.length)throw new Error('Die Grundlage enthält keine Anforderungen.');
    const description=required(input.description,'Geltungsbereich'), name=required(input.name,'Name des Informationsverbunds');
    root['import-profile']={href};
    root['system-characteristics']={
      'system-ids':[{id:uuid()}],'system-name':name,description,
      'system-information':{'information-types':[{title:'Verarbeitete Informationen',description}]},
      status:{state:'other',remarks:'Betriebsstatus noch nicht dokumentiert.'},
      'authorization-boundary':{description}
    };
    root['system-implementation']={components:[{uuid:uuid(),type:'this-system',title:name,description,status:{state:'other',remarks:'Betriebsstatus noch nicht dokumentiert.'}}]};
    root['control-implementation']={description,'implemented-requirements':entries.map(e=>({uuid:uuid(),'control-id':e.value.id,props:[{ns:NS,name:'assessment-status',value:'not-assessed'}]}))};
  } else if(kind==='assessment-plan') {
    if(!input.source||!input.source.current.value['system-security-plan'])throw new Error('Bitte ein Sicherheitskonzept auswählen.');
    root['import-ssp']={href};
    root['reviewed-controls']={'control-selections':[input.ids?.length?{'include-controls':input.ids.map(id=>({'control-id':id}))}:{'include-all':{}}]};
    root.tasks=[{uuid:uuid(),type:'action',title:required(input.name||input.title,'Prüftätigkeit'),description:required(input.description,'Prüfvorgehen')}];
  } else if(kind==='assessment-results') {
    if(!input.source||!input.source.current.value['assessment-plan'])throw new Error('Bitte einen Prüfplan auswählen.');
    root['import-ap']={href};
    root.results=[{uuid:uuid(),title:required(input.name||input.title,'Prüfergebnis'),description:required(input.description,'Beschreibung'),start:new Date().toISOString(),'reviewed-controls':JSON.parse(JSON.stringify(object(input.source.current.value['assessment-plan'])['reviewed-controls']))}];
  } else if(kind==='plan-of-action-and-milestones') {
    if(input.source?.current.value['system-security-plan'])root['import-ssp']={href};else throw new Error('Bitte ein Sicherheitskonzept auswählen.');
    root['poam-items']=[{uuid:uuid(),title:required(input.name||input.title,'Maßnahme'),description:required(input.description,'Maßnahmenbeschreibung')}];
  } else {
    throw new Error('Für dieses Modell den Dokumentassistenten verwenden.');
  }
  return {[kind]:root};
}
export function assessSystem(state:DocumentState,path:string,values:{status:string;reason:string;owner:string;evidence:string;remarks:string}):void {
  if(state.identity.model!=='system-security-plan'||!/^\/system-security-plan\/control-implementation\/implemented-requirements\/\d+$/.test(path)||!Object.prototype.hasOwnProperty.call(statuses,values.status))throw new Error('Ungültige Gesamtbewertung.');
  if(values.status!=='not-assessed')required(values.reason,'Begründung');
  const current=object(valueAt(state.current.value,path));
  const next=ownProps(current,{'assessment-status':values.status,'assessment-reason':values.reason,'responsible-team':values.owner,evidence:values.evidence});
  if(values.remarks)next.remarks=values.remarks;else delete next.remarks;
  saveEntity(state,path,next);
}
export function addObjective(source:DocumentState,controlId:string,id:string,prose:string,workspace:DocumentState[]):void {
  required(id,'Prüfzielkennung');required(prose,'Prüfziel');
  const resolved=resolveProfile(source,workspace);
  if(!resolved.complete||!resolved.catalog)throw new Error('Die Anforderungsgrundlage muss vollständig vorliegen.');
  if(resolved.catalog.current.entries.some(e=>e.key==='id'&&e.node.value===id))throw new Error('Diese Kennung existiert bereits.');
  const root=object(source.current.value[source.identity.model]), next=JSON.parse(JSON.stringify(root));
  const part={id,name:'assessment-objective',prose};
  if(source.identity.model==='catalog') {
    const matches=catalogControls(next).filter(c=>c.value.id===controlId);if(matches.length!==1)throw new Error('Anforderung nicht eindeutig.');
    matches[0].value.parts=[...array(matches[0].value.parts),part];
  }else if(source.identity.model==='profile') {
    const modify=object(next.modify), alters=array(modify.alters);
    alters.push({'control-id':controlId,adds:[{position:'ending',parts:[part]}]});modify.alters=alters;next.modify=modify;
  }else throw new Error('Ein Prüfziel wird am Katalog oder Profil ergänzt.');
  saveEntity(source,'/'+source.identity.model,next);
}
export function linkEvidence(doc:DocumentState,path:string,resourceDoc:DocumentState,resourcePath:string):void {
  const resource=object(valueAt(resourceDoc.current.value,resourcePath)), current=object(valueAt(doc.current.value,path));
  if(!resource.uuid)throw new Error('Nachweis ohne eindeutige UUID.');
  const href=(doc===resourceDoc?'':encodeURIComponent(resourceDoc.name))+'#'+resource.uuid;
  if(array(current.links).some(l=>object(l).href===href))throw new Error('Dieser Nachweis ist bereits zugeordnet.');
  saveEntity(doc,path,{...current,links:[...array(current.links),{href,rel:'evidence',text:string(resource.title)||'Nachweis'}]});
}
export function planRisk(source:DocumentState,riskPath:string,poam:DocumentState,title:string,description:string,deadline:string):void {
  if(poam.identity.model!=='plan-of-action-and-milestones')throw new Error('Ein Maßnahmenplan wird benötigt.');
  const original=object(valueAt(source.current.value,riskPath)), root=JSON.parse(JSON.stringify(poam.current.value['plan-of-action-and-milestones'])) as ObjectValue;
  if(!original.uuid||!original.statement)throw new Error('Ein gültiges Risiko wird benötigt.');
  const risks=array(root.risks).map(object), matches=risks.filter(r=>r.uuid===original.uuid);
  if(matches.length>1)throw new Error('Risiko im Maßnahmenplan ist mehrdeutig.');
  const risk=matches[0]||JSON.parse(JSON.stringify(original)) as ObjectValue;
  if(!matches.length){
    risk.links=[...array(risk.links),{href:encodeURIComponent(source.name)+'#'+original.uuid,rel:'source'}];risks.push(risk);
    const sourceResult=object(valueAt(source.current.value,riskPath.slice(0,riskPath.lastIndexOf('/risks/'))));
    const observations=array(root.observations).map(object);
    for(const related of array(original['related-observations']).map(object)) {
      const existing=observations.filter(o=>o.uuid===related['observation-uuid']);
      const found=array(sourceResult.observations).map(object).filter(o=>o.uuid===related['observation-uuid']);
      if(existing.length>1||(!existing.length&&found.length!==1))throw new Error('Beobachtung zum Risiko fehlt oder ist mehrdeutig.');
      if(!existing.length) {
        const observation=JSON.parse(JSON.stringify(found[0])) as ObjectValue;
        for(const evidence of array(observation['relevant-evidence']).map(object))if(string(evidence.href).startsWith('#'))evidence.href=encodeURIComponent(source.name)+evidence.href;
        observations.push(observation);
      }
    }
    if(observations.length)root.observations=observations;
  }
  if(deadline)risk.deadline=deadline;
  const task:ObjectValue={uuid:uuid(),type:'milestone',title:required(title,'Maßnahme'),description:required(description,'Beschreibung')};
  if(deadline)task.timing={'on-date':{date:deadline}};
  risk.remediations=[...array(risk.remediations),{uuid:uuid(),lifecycle:'planned',title,description,tasks:[task]}];
  root.risks=risks;root['poam-items']=[...array(root['poam-items']),{uuid:uuid(),title,description,'related-risks':[{'risk-uuid':original.uuid}]}];
  const sourceMetadata=object(object(source.current.value[source.identity.model]).metadata), targetMetadata=object(root.metadata);
  for(const key of ['roles','parties','locations']) {
    const values=array(targetMetadata[key]).map(object);
    for(const item of array(sourceMetadata[key]).map(object)) {
      const same=values.filter(v=>key==='roles'?v.id===item.id:v.uuid===item.uuid);
      if(same.length>1||same.length&&JSON.stringify(same[0])!==JSON.stringify(item))throw new Error('Widersprüchliche Zuständigkeit beim Übernehmen des Risikos: '+String(item.id||item.uuid));
      if(!same.length)values.push(JSON.parse(JSON.stringify(item)) as ObjectValue);
    }
    if(values.length)targetMetadata[key]=values;
  }
  saveEntity(poam,'/plan-of-action-and-milestones',root);
}
export interface TransferPreview { components:ObjectValue[]; requirements:Map<string,ObjectValue[]>; skipped:string[]; metadata:Record<string,ObjectValue[]> }
export function previewComponents(source:DocumentState,ssp:DocumentState,workspace:DocumentState[]):TransferPreview {
  const root=object(source.current.value['component-definition']), system=object(ssp.current.value['system-security-plan']);
  const requirements=new Map<string,ObjectValue[]>(), components:ObjectValue[]=[], skipped:string[]=[];
  const transferredMetadata:Record<string,ObjectValue[]>={};
  for(const key of ['roles','parties','locations']) {
    const existing=array(object(system.metadata)[key]).map(object);
    transferredMetadata[key]=array(object(root.metadata)[key]).map(object).filter(value=>{
      const same=existing.filter(e=>key==='roles'?e.id===value.id:e.uuid===value.uuid);
      if(same.length&&JSON.stringify(same[0])!==JSON.stringify(value))throw new Error('Widersprüchliche Stammdaten bei '+key+': '+String(value.id||value.uuid)+'. Vor der Übernahme fachlich zuordnen.');
      return !same.length;
    });
  }
  const ids=new Set(array(object(system['control-implementation'])['implemented-requirements']).map(v=>string(object(v)['control-id'])));
  const baselineRef=resolveUri(ssp,string(object(system['import-profile']).href),workspace,true);
  const baseline=baselineRef.targetDocument ? resolveProfile(baselineRef.targetDocument,workspace) : undefined;
  if(!baseline?.complete)throw new Error('Die Anforderungsgrundlage muss vor der Übernahme vollständig aufgelöst sein.');
  for(const c of array(root.components).map(object)) {
    const converted:ObjectValue={uuid:c.uuid,type:c.type,title:c.title,description:c.description,status:{state:'other',remarks:'Betriebsstatus für diesen Verbund prüfen.'},links:[{href:encodeURIComponent(source.name)+'#'+c.uuid,rel:'source'}]};
    for(const key of ['props','protocols','responsible-roles','remarks'])if(c[key])converted[key]=JSON.parse(JSON.stringify(c[key]));
    components.push(converted);
    for(const ci of array(c['control-implementations']).map(object))for(const r of array(ci['implemented-requirements']).map(object)) {
      const id=string(r['control-id']);
      const ref=resolveUri(source,string(ci.source),workspace,true);
      if(ref.status!=='resolved'||!ref.targetDocument||!baseline.sources.includes(ref.targetDocument)){skipped.push(id+' (Quelle nicht zugeordnet)');continue;}
      if(!ids.has(id)){skipped.push(id);continue;}
      const by:ObjectValue={uuid:uuid(),'component-uuid':c.uuid,description:r.description};
      for(const key of ['props','links','set-parameters','responsible-roles','remarks'])if(r[key])by[key]=JSON.parse(JSON.stringify(r[key]));
      if(by.links)by.links=array(by.links).map(link=>{const l=object(link);return string(l.href).startsWith('#')?{...l,href:encodeURIComponent(source.name)+l.href}:l;});
      if(r['implementation-status'])by['implementation-status']=JSON.parse(JSON.stringify(r['implementation-status']));
      requirements.set(id,[...requirements.get(id)||[],by]);
    }
  }
  return {components,requirements,skipped,metadata:transferredMetadata};
}
export function applyComponentTransfer(ssp:DocumentState,preview:TransferPreview):void {
  const base='/system-security-plan', system=object(ssp.current.value['system-security-plan']);
  const existing=array(object(system['system-implementation']).components).map(object), seen=new Set(existing.map(c=>string(c.uuid)));
  if(preview.components.some(c=>seen.has(string(c.uuid))))throw new Error('Eine Komponente mit derselben UUID ist bereits im Verbund enthalten.');
  const changes:Change[]=preview.components.map(c=>({path:base+'/system-implementation/components/-1',value:c}));
  for(const [key,values]of Object.entries(preview.metadata))if(values.length)changes.push({path:base+'/metadata/'+key,value:[...array(object(system.metadata)[key]),...values]});
  array(object(system['control-implementation'])['implemented-requirements']).map(object).forEach((r,i)=>{
    const values=preview.requirements.get(string(r['control-id']));if(!values?.length)return;
    changes.push({path:base+'/control-implementation/implemented-requirements/'+i+'/by-components',value:[...array(r['by-components']),...values]});
  });
  const candidate=parseDocument(patchText(ssp.current.text,changes)), errors=validateSchema(candidate).filter(e=>e.severity==='error');
  if(errors.length)throw new Error('Übernahme entspricht noch nicht dem SSP-Schema: '+errors[0].pointer);
  update(ssp,changes,'Komponentenvorlagen übernommen; Gesamtbewertungen unverändert');
}
