import { object, array, string, rows, valueAt, ownProperty, statuses, relationships, type ObjectValue } from './model';
import { catalogControls, resolveProfile, type ProfileResult } from './profile';
import { resolveReferences, resolveUri, importTargets, type WorkspaceDocument } from '../references/resolve';
import { detect } from '../oscal/detect';
import { isOscalName } from '../oscal/namespace';

export type EntityKind='document'|'control'|'component'|'capability'|'implementation'|'system'|'inventory'|'plan'|'result'|'observation'|'finding'|'risk'|'action'|'task'|'evidence'|'party'|'role'|'parameter'|'profile'|'mapping';
export interface Entity { key:string; kind:EntityKind; doc:WorkspaceDocument; path:string; id:string; title:string; description:string; value:ObjectValue; group:string }
export interface Requirement { key:string; id:string; title:string; description:string; group:string; groupId:string; catalog:WorkspaceDocument; path:string; value:ObjectValue; assessment?:Entity; status:string; owner:string; reason:string; evidence:string; implementations:Entity[] }
export interface Relation { from:string; to:string; label:string; type:'implementation'|'evidence'|'assessment'|'risk'|'mapping'|'reference' }
export interface Concept { active:WorkspaceDocument; ssp?:WorkspaceDocument; documents:WorkspaceDocument[]; requirements:Requirement[]; entities:Entity[]; relations:Relation[]; problems:string[]; baselineComplete:boolean; baselines:ProfileResult[] }
export interface ConceptFilter { query:string; group:string; component:string; owner:string; status:string; evidence:string }
export const emptyFilter=():ConceptFilter=>({query:'',group:'',component:'',owner:'',status:'',evidence:''});
export const entityKey=(doc:WorkspaceDocument,path:string):string=>doc.name+'::'+path;
function statementText(value:ObjectValue):string {
  const prose=(part:ObjectValue):string=>[string(part.prose),...array(part.parts).map(v=>prose(object(v)))].filter(Boolean).join('\n');
  return array(value.parts).map(object).filter(p=>isOscalName(p,'statement')).map(prose).join('\n');
}
const titleOf=(doc:WorkspaceDocument)=>string(object(object(doc.current.value[detect(doc.current).model]).metadata).title)||doc.name;
function reaches(source:WorkspaceDocument,target:WorkspaceDocument,workspace:WorkspaceDocument[],visited=new Set<WorkspaceDocument>()):boolean {
  if(source===target)return true;if(visited.has(source))return false;visited.add(source);
  return importTargets(source,workspace).some(d=>reaches(d,target,workspace,visited));
}
export function systemFor(doc:WorkspaceDocument,workspace:WorkspaceDocument[],seen=new Set<WorkspaceDocument>()):WorkspaceDocument|undefined {
  if(doc.current.value['system-security-plan'])return doc;
  if(seen.has(doc))return;seen.add(doc);
  for(const target of importTargets(doc,workspace)){const result=systemFor(target,workspace,seen);if(result)return result;}
}
export function buildConcept(active:WorkspaceDocument,workspace:WorkspaceDocument[]):Concept {
  const ssp=systemFor(active,workspace), anchor=ssp||active, requirements:Requirement[]=[], entities:Entity[]=[], relations:Relation[]=[], problems:string[]=[], baselines:ProfileResult[]=[];
  const add=(doc:WorkspaceDocument,path:string,kind:EntityKind,value:ObjectValue,group=''):Entity=>{
    const entity:Entity={key:entityKey(doc,path),doc,path,kind,value,id:string(value['control-id']||value.id||value.uuid),title:string(value.title||value['system-name']||value.name||value['control-id'])||kind,description:string(value.description||value.prose||value.remarks),group};
    entities.push(entity);return entity;
  };
  const root=object(anchor.current.value[detect(anchor.current).model]);
  const baselineDocs:WorkspaceDocument[]=[];
  if(ssp) {
    const ref=resolveUri(ssp,string(object(root['import-profile']).href),workspace,true);
    if(ref.status==='resolved'&&ref.targetDocument)baselineDocs.push(ref.targetDocument);else problems.push('Anforderungsgrundlage des Sicherheitskonzepts fehlt oder ist mehrdeutig.');
  }else if(['catalog','profile'].includes(detect(active.current).model))baselineDocs.push(active);
  else {
    for(const e of active.current.entries)if((e.key==='source'||/\/(source-resource|target-resource)\/href$/.test(e.pointer))&&e.node.type==='string') {
      const r=resolveUri(active,String(e.node.value),workspace,true);if(r.status==='resolved'&&r.targetDocument)baselineDocs.push(r.targetDocument);else problems.push('Anforderungsquelle nicht eindeutig ausgewählt: '+String(e.node.value));
    }
  }
  for(const doc of [...new Set(baselineDocs)]) {
    const resolved=resolveProfile(doc,workspace);baselines.push(resolved);problems.push(...resolved.issues);if(!resolved.catalog)continue;
    const catalog=resolved.catalog;
    const controlList=catalogControls(object(catalog.current.value.catalog)), ids=new Set<string>();
    for(const control of controlList) {
      const id=string(control.value.id);
      if(ids.has(id)){problems.push(catalog.name+': doppelte Anforderungskennung '+id);resolved.complete=false;continue;}ids.add(id);
      const statement=statementText(control.value);
      const entity=add(catalog,control.path,'control',control.value,control.group);entity.description=statement;
      requirements.push({key:entity.key,id,title:entity.title,description:statement,group:control.group,groupId:catalog.name+'::'+control.groupId,catalog,path:control.path,value:control.value,status:'not-assessed',owner:'',reason:'',evidence:'',implementations:[]});
    }
  }
  const dependencies=new Set(baselines.flatMap(b=>b.sources));
  const documents=workspace.filter(d=>d===active||d===anchor||dependencies.has(d)||reaches(d,anchor,workspace)||reaches(anchor,d,workspace));
  // Reusable component templates and crosswalks are available alongside their selected source catalogs.
  for(const doc of workspace)if(!documents.includes(doc)&&['component-definition','mapping-collection'].includes(detect(doc.current).model)) {
    if(resolveReferences(doc,workspace).some(r=>r.status==='resolved'&&r.targetDocument&&dependencies.has(r.targetDocument)))documents.push(doc);
  }
  for(const doc of documents) {
    const model=detect(doc.current).model, rootPath='/'+model, data=object(doc.current.value[model]);
    const documentEntity=add(doc,rootPath,model==='profile'?'profile':model==='assessment-plan'?'plan':'document',data);
    documentEntity.title=titleOf(doc);
    if(model==='system-security-plan')add(doc,rootPath+'/system-characteristics','system',object(data['system-characteristics']));
    for(const entry of doc.current.entries) {
      if(entry.node.type!=='object')continue;
      const p=entry.pointer;let kind:EntityKind|undefined;
      const kinds:Record<string,EntityKind>={components:'component',capabilities:'capability','by-components':'implementation','inventory-items':'inventory',results:'result',observations:'observation',findings:'finding',risks:'risk','poam-items':'action',remediations:'action',tasks:'task',resources:'evidence',parties:'party',roles:'role',params:'parameter','set-parameters':'parameter',maps:'mapping'};
      for(const [key,type]of Object.entries(kinds))if(new RegExp('/'+key+'/\\d+$').test(p)){kind=type;break;}
      if(kind) {
        const entity=add(doc,p,kind,object(valueAt(doc.current.value,p)),titleOf(doc));
        if(kind==='inventory')entity.title=entity.description.slice(0,90)||'Inventareintrag';
        if(kind==='parameter')entity.title=string(entity.value.label||entity.value['param-id']||entity.value.id)||'Parameter';
        if(kind==='mapping')entity.title=array(entity.value.sources).map(s=>string(object(s)['id-ref'])).join(', ')+' → '+array(entity.value.targets).map(s=>string(object(s)['id-ref'])).join(', ');
      }
    }
    if(model==='system-security-plan') {
      const implementation=object(data['control-implementation']);
      array(implementation['implemented-requirements']).map(object).forEach((r,i)=>{
        const path=rootPath+'/control-implementation/implemented-requirements/'+i;
        const matching=requirements.filter(c=>c.id===r['control-id']);
        if(matching.length!==1){problems.push('Umsetzung ohne eindeutige Anforderung: '+string(r['control-id']));return;}
        const requirement=matching[0];
        if(requirement.assessment){problems.push('Mehrere Gesamtbewertungen für '+requirement.id);requirement.status='not-assessed';return;}
        requirement.assessment={key:entityKey(doc,path),doc,path,kind:'implementation',id:requirement.id,title:requirement.title,description:'',value:r,group:requirement.group};
        requirement.status=ownProperty(r,'assessment-status')||'not-assessed';
        if(!Object.prototype.hasOwnProperty.call(statuses,requirement.status)) {problems.push('Unbekannter Gesamtstatus für '+requirement.id);requirement.status='not-assessed';}
        requirement.owner=ownProperty(r,'responsible-team');requirement.reason=ownProperty(r,'assessment-reason');requirement.evidence=ownProperty(r,'evidence');
        requirement.implementations=entities.filter(e=>e.doc===doc&&e.kind==='implementation'&&e.path.startsWith(path+'/'));
        for(const by of requirement.implementations) {
          const targets=entities.filter(e=>e.doc===doc&&e.kind==='component'&&e.id===by.value['component-uuid']);
          if(targets.length===1){relations.push({from:requirement.key,to:targets[0].key,label:'wird umgesetzt durch',type:'implementation'});by.title=targets[0].title;}
          else problems.push('Umsetzung mit fehlender oder mehrdeutiger Komponente: '+requirement.id);
        }
      });
    }
  }
  const entityByKey=new Map(entities.map(e=>[e.key,e]));
  const closest=(doc:WorkspaceDocument,path:string):Entity|undefined=>{
    let p=path;
    while(p){const entity=entityByKey.get(entityKey(doc,p));if(entity)return entity; p=p.slice(0,p.lastIndexOf('/'));}
    return undefined;
  };
  const requirementAt=(doc:WorkspaceDocument,path:string):Requirement|undefined=>requirements.find(r=>(r.catalog===doc||r.catalog.name===doc.name)&&(path===r.path||path.startsWith(r.path+'/'))||r.assessment?.doc===doc&&(path===r.assessment.path||path.startsWith(r.assessment.path+'/')));
  for(const entity of entities) {
    const parent=closest(entity.doc,entity.path.slice(0,entity.path.lastIndexOf('/')).replace(/\/[^/]+$/,''));
    if(parent&&parent.key!==entity.key&&['action','task','observation','finding','risk'].includes(entity.kind)&&['risk','action','result'].includes(parent.kind))relations.push({from:parent.key,to:entity.key,label:entity.kind==='action'?'wird behandelt durch':entity.kind==='task'?'enthält Meilenstein':'dokumentiert',type:['action','task','risk'].includes(entity.kind)?'risk':'assessment'});
  }
  for(const doc of documents) {
    for(const ref of resolveReferences(doc,workspace)) {
      if(ref.status!=='resolved'||!ref.targetDocument)continue;
      const fromRequirement=requirementAt(doc,ref.pointer), targetRequirement=requirementAt(ref.targetDocument,ref.targetPointer||'');
      const from=fromRequirement?entityByKey.get(fromRequirement.key):closest(doc,ref.pointer), to=targetRequirement?entityByKey.get(targetRequirement.key):closest(ref.targetDocument,ref.targetPointer||'');
      if(!from||!to||from.key===to.key)continue;
      const type:Relation['type']=to.kind==='evidence'?'evidence':to.kind==='risk'||from.kind==='risk'?'risk':['finding','observation','result','plan'].includes(from.kind)?'assessment':'reference';
      const label=to.kind==='evidence'?'verweist auf Nachweis':to.kind==='risk'?'behandelt / betrifft Risiko':to.kind==='observation'?'stützt sich auf Beobachtung':to.kind==='finding'?'bezieht sich auf Befund':from.kind==='finding'&&to.kind==='control'?'prüft':'verweist auf';
      relations.push({from:from.key,to:to.key,type,label});
    }
    if(doc.current.value['mapping-collection']) for(const row of rows({current:doc.current,identity:detect(doc.current)}))if(row.kind==='map') {
      const parent=object(valueAt(doc.current.value,row.path.replace(/\/maps\/\d+$/,'')));
      const source=resolveUri(doc,string(object(parent['source-resource']).href),workspace,true), target=resolveUri(doc,string(object(parent['target-resource']).href),workspace,true);
      for(const a of array(row.value.sources).map(object))for(const b of array(row.value.targets).map(object)) {
        const mappingTarget=(doc:WorkspaceDocument|undefined,id:string):Entity|Requirement|undefined=>{
          if(!doc)return;
          const matched=requirements.find(r=>(r.catalog===doc||baselines.some(base=>base.catalog===r.catalog&&base.sources.includes(doc)))&&r.id===id);
          if(matched)return matched;
          const controls=catalogControls(object(doc.current.value.catalog)).filter(c=>c.value.id===id);if(controls.length!==1)return;
          const key=entityKey(doc,controls[0].path),existing=entities.find(e=>e.key===key);if(existing)return existing;
          const node=add(doc,controls[0].path,'mapping',controls[0].value);node.title=id+' · '+node.title;return node;
        };
        const from=mappingTarget(source.targetDocument,string(a['id-ref'])), to=mappingTarget(target.targetDocument,string(b['id-ref']));
        if(from&&to)relations.push({from:from.key,to:to.key,label:relationships[row.status]||row.status,type:'mapping'});
      }
    }
  }
  const uniqueRelations=[...new Map(relations.map(r=>[r.from+'|'+r.to+'|'+r.type,r])).values()];
  return {active,ssp,documents,requirements,entities,relations:uniqueRelations,problems:[...new Set(problems)],baselineComplete:baselines.length>0&&baselines.every(b=>b.complete)&&!problems.some(p=>/doppelte|Gesamtbewertungen|ohne eindeutige Anforderung/.test(p)),baselines};
}
export function filterRequirements(concept:Concept,filter:ConceptFilter):Requirement[] {
  const query=filter.query.trim().toLocaleLowerCase('de');
  return concept.requirements.filter(r=>(!filter.group||r.groupId===filter.group||r.group===filter.group||r.group.startsWith(filter.group+' /'))&&(!filter.status||r.status===filter.status)&&(!filter.owner||r.owner===filter.owner)&&(!filter.component||r.implementations.some(i=>i.value['component-uuid']===filter.component))&&(!filter.evidence||(filter.evidence==='missing'?!hasEvidence(concept,r):hasEvidence(concept,r)))&&(!query||[r.id,r.title,r.description,r.group,r.owner,r.reason,r.evidence,...r.implementations.map(i=>i.description)].join(' ').toLocaleLowerCase('de').includes(query)));
}
export function hasEvidence(concept:Concept,r:Requirement):boolean {
  if(r.evidence.trim())return true;
  const keys=new Set([r.key,...r.implementations.map(i=>i.key)]);
  return concept.relations.some(e=>keys.has(e.from)&&e.type==='evidence');
}
export interface CountGroup { key:string; label:string; total:number; statuses:Record<string,number> }
export function requirementCounts(requirements:Requirement[]):CountGroup[] {
  const groups=new Map<string,CountGroup>(), seen=new Set<string>();
  for(const r of requirements) {
    if(seen.has(r.key))continue;seen.add(r.key);
    let group=groups.get(r.groupId);if(!group){group={key:r.groupId,label:r.group.split(' / ').slice(-1)[0],total:0,statuses:Object.fromEntries(Object.keys(statuses).map(k=>[k,0]))};groups.set(r.groupId,group);}
    group.total++;group.statuses[r.status in statuses?r.status:'not-assessed']++;
  }
  return [...groups.values()];
}
export function fulfillment(requirements:Requirement[]):{total:number;applicable:number;fulfilled:number;percent:number|null} {
  const unique=[...new Map(requirements.map(r=>[r.key,r])).values()], applicable=unique.filter(r=>r.status!=='not-applicable').length, fulfilled=unique.filter(r=>r.status==='fulfilled').length;
  return {total:unique.length,applicable,fulfilled,percent:applicable?fulfilled/applicable*100:null};
}
export function requirementCsv(concept:Concept,requirements=concept.requirements):string {
  const cell=(s:string)=>'"'+(/^\s*[=+@-]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
  const values=[['Sicherheitskonzept','Katalog','Gruppe','Anforderung','Titel','SOLL','Gesamtstatus','Begründung','Verantwortlich','IST je Komponente','Nachweise'],...requirements.map(r=>[titleOf(concept.ssp||concept.active),r.catalog.name,r.group,r.id,r.title,r.description,concept.ssp?statuses[r.status]:'Ohne Gesamtbewertung',r.reason,r.owner,r.implementations.map(i=>i.title+': '+i.description).join('\n'),r.evidence])];
  return '\ufeff'+values.map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';
}
