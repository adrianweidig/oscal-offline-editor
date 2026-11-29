import { array, object, string, uuid, type ObjectValue } from './model';
import { parseDocument } from '../json/document';
import { detect } from '../oscal/detect';
import { resolveUri, type WorkspaceDocument } from '../references/resolve';
import { validateSchema } from '../validation/validate';
import { effectiveNamespace } from '../oscal/namespace';

export interface CatalogControl { value:ObjectValue; path:string; group:string; groupId:string; parents:ObjectValue[]; groups:ObjectValue[] }
export interface ProfileResult { complete:boolean; catalog?:WorkspaceDocument; issues:string[]; sources:WorkspaceDocument[] }
const clone=<T>(v:T):T => JSON.parse(JSON.stringify(v)) as T;
export function catalogControls(root:ObjectValue):CatalogControl[] {
  const out:CatalogControl[]=[];
  function walk(v:ObjectValue,path:string,parents:ObjectValue[],groups:ObjectValue[],groupId='ungrouped'):void {
    array(v.controls).forEach((c,i) => { const value=object(c), p=path+'/controls/'+i;out.push({value,path:p,parents,groups,group:groups.map(g=>string(g.title||g.id)).join(' / ')||'Ohne Gruppe',groupId});walk(value,p,[...parents,value],groups,groupId); });
    array(v.groups).forEach((g,i) => walk(object(g),path+'/groups/'+i,parents,[...groups,object(g)],path+'/groups/'+i));
  }
  walk(root,'/catalog',[],[]);return out;
}
/** Bounded glob matcher: user patterns never become executable regular expressions. */
export function globMatch(pattern:string,text:string):boolean {
  let p=0,t=0,star=-1,last=0,steps=0;
  while(t<text.length) {
    if(++steps>1000000)throw new Error('Auswahlmuster überschreitet das Verarbeitungslimit.');
    if(p<pattern.length && (pattern[p]==='?'||pattern[p]===text[t])) {p++;t++;}
    else if(pattern[p]==='*') {star=p++;last=t;}
    else if(star>=0) {p=star+1;t=++last;}
    else return false;
  }
  while(pattern[p]==='*')p++;
  return p===pattern.length;
}
export function selection(entries:CatalogControl[], directive:ObjectValue, ancestors=true):Set<ObjectValue> {
  const included=new Set<ObjectValue>();
  function choose(rules:unknown, parents:boolean):Set<ObjectValue> {
    const chosen=new Set<ObjectValue>();
    for(const rule of array(rules).map(object)) {
      const ids=new Set(array(rule['with-ids']).map(string)), patterns=array(rule.matching).map(p=>string(object(p).pattern)).filter(Boolean);
      const direct=entries.filter(e=>ids.has(string(e.value.id))||patterns.some(p=>globMatch(p,string(e.value.id))));
      for(const e of direct) {
        chosen.add(e.value); if(parents) e.parents.forEach(c=>chosen.add(c));
        if(rule['with-child-controls']==='yes') for(const child of entries) if(child.parents.includes(e.value)) chosen.add(child.value);
      }
    }
    return chosen;
  }
  if(directive['include-all']!==undefined)entries.forEach(e=>included.add(e.value));
  else choose(directive['include-controls'],ancestors).forEach(c=>included.add(c));
  // Excluding a parent must not silently discard explicitly selected child controls.
  choose(directive['exclude-controls'],false).forEach(c=>included.delete(c));
  return included;
}
function withoutChildren(v:ObjectValue):ObjectValue {const out=clone(v);delete out.controls;delete out.groups;return out;}
function retainTree(v:ObjectValue,chosen:Set<ObjectValue>,root=false):ObjectValue {
  const out=withoutChildren(v), controls:ObjectValue[]=[], groups:ObjectValue[]=[];
  for(const item of array(v.controls).map(object)) {
    const nested=retainTree(item,chosen);
    if(chosen.has(item))controls.push(nested);else controls.push(...array(nested.controls).map(object));
  }
  for(const item of array(v.groups).map(object)) {
    const nested=retainTree(item,chosen);
    if(array(nested.controls).length||array(nested.groups).length)groups.push(nested);
  }
  if(controls.length)out.controls=controls;
  if(groups.length)out.groups=groups;
  if(root)for(const key of ['metadata','uuid','back-matter'])delete out[key];
  return out;
}
function eachObject(v:unknown,visit:(v:ObjectValue,parent?:ObjectValue,key?:string,index?:number)=>void,parent?:ObjectValue,key?:string,index?:number):void {
  if(Array.isArray(v)) {v.forEach((child,i)=>eachObject(child,visit,parent,key,i));return;}
  if(!v||typeof v!=='object')return;
  const obj=object(v);visit(obj,parent,key,index);
  for(const [k,child]of Object.entries(obj)) if(k!=='metadata')eachObject(child,visit,obj,k);
}
const profileCache=new WeakMap<WorkspaceDocument,{documents:WorkspaceDocument[];revisions:object[];bindings:string[];result:ProfileResult}>();
export function resolveProfile(source:WorkspaceDocument,workspace:WorkspaceDocument[],stack:WorkspaceDocument[]=[]):ProfileResult {
  if(stack.length)return resolveProfileUncached(source,workspace,stack);
  const documents=[source,...workspace], bindings=documents.map(d=>[...d.bindings||[]].map(([uri,target])=>uri+'='+documents.indexOf(target)).join('\n'));
  const previous=profileCache.get(source);
  if(previous&&previous.documents.length===documents.length&&documents.every((d,i)=>previous.documents[i]===d&&previous.revisions[i]===d.current&&previous.bindings[i]===bindings[i]))return previous.result;
  let result:ProfileResult;
  try{result=resolveProfileUncached(source,workspace,stack);}catch(e){result={complete:false,issues:[e instanceof Error?e.message:String(e)],sources:[source]};}
  profileCache.set(source,{documents,revisions:documents.map(d=>d.current),bindings,result});return result;
}
function resolveProfileUncached(source:WorkspaceDocument,workspace:WorkspaceDocument[],stack:WorkspaceDocument[]=[]):ProfileResult {
  const issues:string[]=[], sources:WorkspaceDocument[]=[source];
  const fail=(message:string):ProfileResult=>({complete:false,issues:[message],sources});
  const identity=detect(source.current);
  if(source.current.unsafeNumbers.length || !identity.supported)return fail(source.name+': Modell oder Zahlenbereich ist nicht unterstützt.');
  if(identity.model==='catalog') {
    const invalid=validateSchema(source.current).filter(e=>e.severity==='error');
    if(invalid.length)return fail(source.name+': Katalog entspricht nicht dem Schema ('+invalid[0].pointer+').');
    const ids=catalogControls(object(source.current.value.catalog)).map(e=>string(e.value.id));
    if(new Set(ids).size!==ids.length)return fail(source.name+': doppelte Anforderungskennungen.');
    return {complete:true,catalog:source,issues,sources};
  }
  if(identity.model!=='profile')return fail(source.name+': Ein Katalog oder Profil wird benötigt.');
  if(stack.includes(source) || stack.length>=32)return fail('Profilimporte enthalten einen Zyklus oder überschreiten 32 Ebenen.');
  const invalid=validateSchema(source.current).filter(e=>e.severity==='error');
  if(invalid.length)return fail(source.name+': Profil entspricht nicht dem Schema ('+invalid[0].pointer+').');
  const profile=object(source.current.value.profile), imported:{root:ObjectValue;entries:CatalogControl[];chosen:Set<ObjectValue>}[]=[];
  for(const item of array(profile.imports).map(object)) {
    const target=resolveUri(source,string(item.href),workspace,true);
    if(target.status!=='resolved'||!target.targetDocument) {issues.push('Import nicht eindeutig ausgewählt: '+string(item.href));continue;}
    const result=resolveProfile(target.targetDocument,workspace,[...stack,source]);sources.push(...result.sources);issues.push(...result.issues);
    if(!result.complete||!result.catalog)continue;
    const root=object(clone(result.catalog.current.value.catalog)), entries=catalogControls(root), chosen=selection(entries,item);
    imported.push({root,entries,chosen});
  }
  if(imported.length!==array(profile.imports).length)return {complete:false,issues,sources:[...new Set(sources)]};
  const merge=object(profile.merge), method=string(object(merge.combine).method)||'keep';
  if(!['keep','use-first'].includes(method))return fail('Diese Combine-Methode ist nicht eindeutig spezifiziert: '+method);
  const seen=new Set<string>(), pool:CatalogControl[]=[];
  for(const group of imported)for(const e of group.entries)if(group.chosen.has(e.value)) {
    const id=string(e.value.id);
    if(seen.has(id)) {
      if(method==='keep')return fail('Mehrdeutige Anforderungskennung bei der Profilzusammenführung: '+id);
      group.chosen.delete(e.value);
    }else {seen.add(id);pool.push(e);}
  }
  const catalog:ObjectValue={uuid:profile.uuid,metadata:clone(profile.metadata)};
  let loose:unknown[]=[];
  for(const i of imported) {
    eachObject(i.root,(v,parent,key)=>{if(key==='params' && !parent?.id)loose.push(v);});
    // Parameters attached to groups are loose relative to the flattened control list.
    for(const entry of i.entries)for(const g of entry.groups)loose.push(...array(g.params));
  }
  loose=[...new Set(loose)];
  if(merge['as-is']===true) {
    for(const i of imported) {const tree=retainTree(i.root,i.chosen,true);for(const key of ['controls','groups'])if(array(tree[key]).length)catalog[key]=[...array(catalog[key]),...array(tree[key])];}
    eachObject(catalog,(v,_parent,key)=>{if(key==='groups')delete v.params;});
  }else if(merge.custom) {
    const custom=(v:ObjectValue):ObjectValue=>{
      const out=clone(v);delete out['insert-controls'];
      if(v.id) {
        const inherited=[...new Set(imported.flatMap(i=>i.entries.flatMap(e=>e.groups)).filter(g=>g.id===v.id))];
        if(inherited.length>1&&inherited.some(g=>JSON.stringify(withoutChildren(g))!==JSON.stringify(withoutChildren(inherited[0]))))throw new Error('Mehrdeutige ursprüngliche Gruppe: '+string(v.id));
        if(inherited[0])for(const [key,value]of Object.entries(withoutChildren(inherited[0])))if(key!=='id') {
          if(Array.isArray(value))out[key]=[...clone(value),...array(out[key])];else out[key]=clone(value);
        }
      }
      for(const insertion of array(v['insert-controls']).map(object)) {
        const selected=selection(pool,insertion,false), controls=pool.filter(e=>selected.has(e.value)).map(e=>withoutChildren(e.value));
        if(insertion.order==='ascending'||insertion.order==='descending')controls.sort((a,b)=>(string(a.id)<string(b.id)?-1:string(a.id)>string(b.id)?1:0)*(insertion.order==='descending'?-1:1));
        if(controls.length)out.controls=[...array(out.controls),...controls];
      }
      if(Array.isArray(v.groups))out.groups=v.groups.map(g=>custom(object(g)));
      return out;
    };
    Object.assign(catalog,custom(object(merge.custom)));
  }else catalog.controls=pool.map(e=>withoutChildren(e.value));
  const attachedParams=new Set<string>();
  eachObject(catalog,(v,parent,key)=>{if(key==='params'&&parent!==catalog)attachedParams.add(string(v.id));});
  loose=loose.filter(p=>!attachedParams.has(string(object(p).id)));
  if(loose.length)catalog.params=[...array(catalog.params),...clone(loose)];
  const resources=[...imported.flatMap(i=>array(object(i.root['back-matter']).resources)),...array(object(profile['back-matter']).resources)];
  if(resources.length) {
    const unique=new Map<string,ObjectValue>();
    for(const r of resources.map(object)) {
      const old=unique.get(string(r.uuid));if(old && JSON.stringify(old)!==JSON.stringify(r))return fail('Widersprüchliche Ressourcen mit derselben UUID: '+string(r.uuid));
      unique.set(string(r.uuid),r);
    }
    catalog['back-matter']={resources:clone([...unique.values()])};
  }
  const modify=object(profile.modify);
  for(const setting of array(modify['set-parameters']).map(object)) {
    const matches:ObjectValue[]=[];eachObject(catalog,(v,_parent,key)=>{if(key==='params'&&v.id===setting['param-id'])matches.push(v);});
    if(!matches.length)issues.push('Parameter nicht im Ergebnis enthalten: '+string(setting['param-id']));
    for(const param of matches) {
      for(const [key,value]of Object.entries(setting)) {
        if(key==='param-id')continue;
        if(['props','links','constraints','guidelines'].includes(key)) {
          const extra=clone(array(value));
          param[key]=[...array(param[key]).filter(old=>!extra.some(item=>key==='props'&&object(item).uuid&&object(item).uuid===object(old).uuid)),...extra];
        }else param[key]=clone(value);
      }
      if(setting.values)delete param.select;if(setting.select)delete param.values;
    }
  }
  for(const alteration of array(modify.alters).map(object)) {
    const controls=catalogControls(catalog).filter(e=>e.value.id===alteration['control-id']);
    if(controls.length!==1){issues.push('Anpassung ohne eindeutiges Ziel: '+string(alteration['control-id']));continue;}
    const target=controls[0].value;
    for(const remove of array(alteration.removes).map(object)) {
      const criteria=Object.keys(remove).filter(k=>k.startsWith('by-'));if(!criteria.length)continue;
      function prune(v:ObjectValue):void {
        for(const [key,value]of Object.entries(v))if(Array.isArray(value)) {
          const singular:Record<string,string>={params:'param',props:'prop',links:'link',parts:'part',controls:'control',mappings:'mapping',maps:'map'};
          const filtered=value.filter(item=>{
            const entry=object(item);
            const match=criteria.every(c=> c==='by-item-name'?singular[key]===remove[c]: c==='by-ns' ? effectiveNamespace(entry)===remove[c] : entry[c.slice(3)]===remove[c]);
            if(match)return false;prune(entry);return true;
          });
          if(filtered.length)v[key]=filtered;else delete v[key];
        }
      }
      prune(target);
    }
    for(const add of array(alteration.adds).map(object)) {
      let location:{v:ObjectValue;parent?:ObjectValue;key?:string;index?:number}={v:target};
      if(add['by-id']) {
        const matches:typeof location[]=[];
        eachObject(target,(v,parent,key,index)=>{if(v!==target&&v.id===add['by-id'])matches.push({v,parent,key,index});});
        if(matches.length!==1){issues.push('Ergänzung ohne eindeutiges Ziel: '+string(add['by-id']));continue;}location=matches[0];
      }
      const beside=!!add['by-id'] && ['before','after'].includes(string(add.position)), dest=beside?location.parent!:location.v;
      if(!dest){issues.push('Ergänzung ohne gültiges Elternelement.');continue;}
      if(add.title!==undefined)dest.title=clone(add.title);
      for(const key of ['params','props','links','parts'])if(add[key]) {
        const values=clone(array(add[key])), previous=array(dest[key]);
        const index=beside && key===location.key ? (location.index||0)+(add.position==='after'?1:0) : ['starting','before'].includes(string(add.position))?0:previous.length;
        dest[key]=[...previous.slice(0,index),...values,...previous.slice(index)];
      }
    }
  }
  // Keep referenced loose parameters/resources, including transitive parameter/resource references.
  const mentioned=new Set<string>();
  const collect=(value:unknown):void=>{if(typeof value==='string'){for(const m of value.matchAll(/\{\{\s*insert:\s*param,\s*([^\s}]+)\s*\}\}/g))mentioned.add(m[1]);if(value.startsWith('#'))mentioned.add(value.slice(1));}else if(Array.isArray(value))value.forEach(collect);else if(value&&typeof value==='object')Object.entries(value).filter(([k])=>!['params','back-matter','metadata'].includes(k)).forEach(([,v])=>collect(v));};
  collect(catalog);collect(catalog.metadata);
  for(const entry of catalogControls(catalog)){for(const param of array(entry.value.params))collect(param);for(const group of entry.groups)for(const param of array(group.params))collect(param);}
  const looseParams=array(catalog.params).map(object), remainingResources=array(object(catalog['back-matter']).resources).map(object);
  for(let pass=0;pass<64;pass++){const size=mentioned.size;for(const p of looseParams)if(mentioned.has(string(p.id)))collect(p);for(const r of remainingResources)if(mentioned.has(string(r.uuid)))collect(r);if(size===mentioned.size)break;}
  if(looseParams.length){const kept=looseParams.filter(p=>mentioned.has(string(p.id)));if(kept.length)catalog.params=kept;else delete catalog.params;}
  if(remainingResources.length){const kept=remainingResources.filter(r=>mentioned.has(string(r.uuid)));if(kept.length)catalog['back-matter']={resources:kept};else delete catalog['back-matter'];}
  try {
    const parsed=parseDocument(JSON.stringify({catalog},null,2)+'\n');
    const invalid=validateSchema(parsed).filter(e=>e.severity==='error');
    const resultIds=catalogControls(catalog).map(e=>string(e.value.id));
    if(new Set(resultIds).size!==resultIds.length)return fail('Die benutzerdefinierte Gruppierung enthält Anforderungen mehrfach.');
    if(invalid.length)return fail('Das aufgelöste Profil ist nicht schemagültig: '+invalid[0].pointer);
    return {complete:true,catalog:{name:source.name.replace(/\.json$/i,'')+'-aufgeloest.json',current:parsed},issues,sources:[...new Set(sources)]};
  }catch(e){return fail(e instanceof Error?e.message:String(e));}
}
export function resolvedCatalogText(result:ProfileResult):string {
  if(!result.complete||!result.catalog)throw new Error('Das Profil ist noch nicht vollständig aufgelöst.');
  const value=clone(result.catalog.current.value), catalog=object(value.catalog);
  catalog.uuid=uuid();object(catalog.metadata)['last-modified']=new Date().toISOString();
  return JSON.stringify(value,null,2)+'\n';
}
