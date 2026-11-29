import type { ParsedDocument } from '../json/document';
import { classifyLink, validUuid } from '../security/limits';
import { resolveProfile } from '../domain/profile';
import { isOscalName } from '../oscal/namespace';

export interface WorkspaceDocument { name: string; current: ParsedDocument; bindings?: ReadonlyMap<string, WorkspaceDocument>; resourcePaths?:ReadonlySet<string> }
export interface Reference { pointer: string; value: string; status: 'resolved' | 'missing' | 'ambiguous' | 'external' | 'blocked'; target?: string; targetDocument?: WorkspaceDocument; targetPointer?: string }
const anchorCache = new WeakMap<ParsedDocument, Map<string, string[]>>();
export function anchorPaths(doc: ParsedDocument, value: string): string[] {
  let index = anchorCache.get(doc);
  if (!index) {
    index = new Map();
    for (const e of doc.entries) if ((e.key === 'id' || e.key === 'uuid') && e.node.type === 'string') {
      const key = e.key === 'uuid' ? String(e.node.value).toLowerCase() : String(e.node.value);
      const locations = index.get(key) ?? [];
      locations.push(e.pointer.replace(/\/(id|uuid)$/, '')); index.set(key, locations);
    }
    anchorCache.set(doc, index);
  }
  return index.get(validUuid(value) ? value.toLowerCase() : value) ?? [];
}
const rootName = (doc: WorkspaceDocument): string => ['catalog','profile','component-definition','system-security-plan','assessment-plan','assessment-results','plan-of-action-and-milestones','mapping-collection'].find(k=>k in doc.current.value)||'';
const at = (doc: WorkspaceDocument, path: string): unknown => {
  let v: unknown = doc.current.value;
  for (const k of path.split('/').slice(1)) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[k.replace(/~1/g,'/').replace(/~0/g,'~')] : undefined;
  return v;
};

/** Resolves selected resources only. No URL or filesystem access is performed. */
export function resolveUri(source: WorkspaceDocument, value: string, workspace: WorkspaceDocument[], followResources = false, visited = new Set<string>(), pointer = ''): Reference {
  const result: Reference = { pointer, value, status:'missing' };
  const visitKey = workspace.indexOf(source) + ':' + value;
  if (visited.has(visitKey) || visited.size > 128) return { ...result, status:'ambiguous' };
  visited = new Set(visited); visited.add(visitKey);
  const kind = classifyLink(value);
  if (kind === 'blocked') return { ...result, status:'blocked' };
  const hash=value.indexOf('#');
  let file:string, fragment:string;
  try { file=decodeURIComponent(hash < 0 ? value : value.slice(0,hash)); fragment=hash < 0 ? '' : decodeURIComponent(value.slice(hash+1)); }
  catch { return { ...result,status:'blocked' }; }
  if (file && classifyLink(file.replace(/ /g,'%20').replace(/#/g,'%23')) === 'blocked') return { ...result,status:'blocked' };
  const bound = source.bindings?.get(value) || source.bindings?.get(hash < 0 ? value : value.slice(0,hash));
  if (kind === 'external' && (!bound || !workspace.includes(bound))) return { ...result,status:'external' };
  const base=file.split('/').pop() || '';
  if(!followResources && source.resourcePaths?.has(file))return {...result,status:'resolved',target:file};
  const candidates = bound && workspace.includes(bound) ? [bound] : !file ? [source] : workspace.filter(d => d.name === file || d.name === base);
  if (candidates.length !== 1) return { ...result,status:candidates.length ? 'ambiguous' : 'missing' };
  const target=candidates[0], locations=fragment ? anchorPaths(target.current,fragment) : [''];
  if (locations.length !== 1) return { ...result,status:locations.length ? 'ambiguous' : 'missing' };
  const location=locations[0];
  if (followResources && /\/back-matter\/resources\/\d+$/.test(location)) {
    const resource=at(target,location) as {rlinks?: {href?:string}[]};
    const links=(resource.rlinks || []).filter(l => typeof l.href === 'string');
    const resolved=links.map(l => resolveUri(target,l.href!,workspace,true,visited,pointer));
    const available=resolved.filter(r => r.status === 'resolved');
    const unique=available.filter((r,i) => available.findIndex(x => x.targetDocument===r.targetDocument && x.targetPointer===r.targetPointer)===i);
    if (unique.length===1) return {...unique[0],pointer,value};
    if (unique.length>1) return {...result,status:'ambiguous'};
    return {...result,status:resolved.some(r => r.status==='ambiguous') ? 'ambiguous' : resolved.some(r => r.status==='external') ? 'external' : 'missing'};
  }
  return {...result,status:'resolved',target:target.name,targetDocument:target,targetPointer:location};
}
export function importTargets(source: WorkspaceDocument, workspace: WorkspaceDocument[]): WorkspaceDocument[] {
  const root=rootName(source), data=source.current.value[root] as Record<string,unknown> || {};
  const hrefs: string[]=[];
  for (const key of ['import-profile','import-ssp','import-ap']) {
    const value=data[key] as {href?:string} | undefined; if (typeof value?.href==='string') hrefs.push(value.href);
  }
  if (root==='profile' && Array.isArray(data.imports)) for(const item of data.imports) if(typeof item.href==='string') hrefs.push(item.href);
  return [...new Set(hrefs.map(href => resolveUri(source,href,workspace,true)).filter(r => r.status==='resolved').map(r => r.targetDocument!))];
}
/** UUID scopes follow the OSCAL import chain; unrelated files never satisfy a reference. */
export function resolveReferences(source: WorkspaceDocument, workspace: WorkspaceDocument[]): Reference[] {
  const out: Reference[] = [], scope: WorkspaceDocument[]=[];
  const visit=(doc:WorkspaceDocument):void => { if(scope.includes(doc))return; scope.push(doc); for(const next of importTargets(doc,workspace))visit(next); };
  visit(source);
  const ssp=scope.find(d=>rootName(d)==='system-security-plan');
  const baseline=ssp ? importTargets(ssp,workspace).map(d=>resolveProfile(d,workspace)).find(r=>r.complete) : undefined;
  for(const e of source.current.entries) {
    if(e.node.type!=='string')continue;
    const key=e.key.endsWith('-uuid') || e.key.endsWith('-id') ? e.key : /-(uuids|ids)\/\d+$/.test(e.pointer) ? e.pointer.split('/').slice(-2,-1)[0].replace(/s$/,'') : '';
    const uuidRef=key.endsWith('-uuid');
    const idRef=['control-id','role-id','statement-id','objective-id','param-id','target-id'].includes(key);
    const value=String(e.node.value);
    if(uuidRef || idRef) {
      const matchKind=(path:string):boolean => {
        const types:Record<string,string[]>={component:['components'],party:['parties'],location:['locations'],role:['roles'],task:['tasks'],observation:['observations'],risk:['risks'],finding:['findings'],activity:['activities'],'inventory-item':['inventory-items'],'implementation-statement':['statements'],statement:['parts'],objective:['parts'],param:['params'],provided:['provided'],inherited:['inherited'],response:['remediations']};
        const name=key.replace(/-(uuid|id)$/,'');
        const candidates=types[name];
        if(name==='control')return /\/controls\/\d+$/.test(path);
        if(name==='target'||name==='objective'||name==='statement')return /\/parts\/\d+$/.test(path);
        return !candidates || candidates.some(k => new RegExp('/'+k+'/\\d+$').test(path));
      };
      let matches:{doc:WorkspaceDocument;path:string}[]=[];
      let referenceScope=scope;
      if(baseline?.catalog&&['control-id','statement-id','objective-id','param-id','target-id'].includes(key))referenceScope=[...scope.filter(d=>!['catalog','profile'].includes(rootName(d))),baseline.catalog];
      if(rootName(source)==='component-definition'&&idRef&&key!=='role-id') {
        const match=e.pointer.match(/^(.*\/control-implementations\/\d+)\//);
        if(match){const ci=at(source,match[1]) as {source?:string};const target=resolveUri(source,ci.source||'',workspace,true).targetDocument;if(target){const resolved=resolveProfile(target,workspace);if(resolved.catalog)referenceScope=[source,resolved.catalog];}}
      }
      if(!uuidRef || validUuid(value)) for(const doc of referenceScope) {
        const found=anchorPaths(doc.current,value).filter(matchKind).filter(path=>{
          const type=key==='target-id'?at(source,e.pointer.replace(/\/target-id$/,'/type')):key;
          const target=at(doc,path);
          if(type==='objective-id')return isOscalName(target,'assessment-objective','objective');
          if(type==='statement-id')return isOscalName(target,'statement','item');
          return true;
        }).map(path => ({doc,path}));
        if(doc===source && found.length) { matches=found;break; }
        matches.push(...found);
      }
      out.push({pointer:e.pointer,value,status:matches.length===1?'resolved':matches.length?'ambiguous':'missing',target:matches[0]?.doc.name,targetDocument:matches[0]?.doc,targetPointer:matches[0]?.path});
    } else if(e.key==='href' || e.key==='source') {
      const follow=e.key==='source' || /\/(imports\/\d+|import-profile|import-ssp|import-ap|source-resource|target-resource)\/href$/.test(e.pointer);
      out.push(resolveUri(source,value,workspace,follow,new Set(),e.pointer));
    }
  }
  return out;
}
export function referenceCycles(workspace: WorkspaceDocument[]): string[][] {
  const edges=new Map<WorkspaceDocument, WorkspaceDocument[]>();
  for(const doc of workspace) {
    const linked=new Set(doc.current.entries.filter(e => e.node.type==='string' && (e.key==='href'||e.key==='source')).map(e => resolveUri(doc,String(e.node.value),workspace)).filter(r => r.status==='resolved' && r.targetDocument!==doc).map(r => r.targetDocument));
    edges.set(doc,workspace.filter(d => linked.has(d)));
  }
  const done=new Set<WorkspaceDocument>(), active:WorkspaceDocument[]=[], cycles:string[][]=[];
  function visit(doc:WorkspaceDocument):void {
    const index=active.indexOf(doc); if(index>=0) {cycles.push([...active.slice(index),doc].map(d=>d.name));return;} if(done.has(doc))return;
    active.push(doc); for(const next of edges.get(doc)||[])visit(next); active.pop();done.add(doc);
  }
  workspace.forEach(visit);return cycles;
}
