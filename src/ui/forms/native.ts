import { DocumentState } from '../../core/changes/state';
import { array, object, string, valueAt, ownProperty, type ObjectValue } from '../../core/domain/model';
import { blankValue, expandSchema, schemaAt, saveEntity, ownProps, type FieldSchema } from '../../core/domain/workflow';
import { importTargets, type WorkspaceDocument } from '../../core/references/resolve';
import { childPointer } from '../../core/json/document';
import { button, element, clear } from '../components/dom';
import { field, select } from './inputs';
import { labelFor, wb } from '../i18n/de';

export interface FormActions { changed:()=>void; draft:(v:boolean)=>void; report:(e:unknown)=>void }
export const formModel=(doc:DocumentState):string=>doc.identity.version+'/'+doc.identity.model;
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
export function referenceChoices(key:string,doc:WorkspaceDocument,workspace:WorkspaceDocument[]):Record<string,string> {
  const scope:WorkspaceDocument[]=[];
  const visit=(d:WorkspaceDocument):void=>{if(scope.includes(d))return;scope.push(d);importTargets(d,workspace).forEach(visit);};visit(doc);
  const collections:Record<string,string[]>={'component-uuid':['components'],'party-uuid':['parties'],'party-uuids':['parties'],'role-id':['roles'],'risk-uuid':['risks'],'finding-uuid':['findings'],'observation-uuid':['observations'],'task-uuid':['tasks'],'statement-id':['parts'],'target-id':['parts'],'param-id':['params'],'control-id':['controls'],'with-ids':['controls']};
  const choices:Record<string,string>={};const types=collections[key];if(!types)return choices;
  const seen=new Set<string>();
  for(const d of scope)for(const e of d.current.entries)if(e.node.type==='object'&&types.some(k=>new RegExp('/'+k+'/\\d+$').test(e.pointer))) {
    const value=object(valueAt(d.current.value,e.pointer)), id=string(value.uuid||value.id);if(!id||seen.has(id))continue;seen.add(id);
    choices[id]=[id,string(value.title||value.name||value.prose).slice(0,85)].filter(Boolean).join(' · ');
  }
  return choices;
}
/** Model-specific forms edit a detached draft and commit only changed fields. */
export function renderNativeFields(host:HTMLElement,model:string,draft:ObjectValue,path:string,schema:FieldSchema,changed:()=>void,workspace:WorkspaceDocument[]=[],doc?:WorkspaceDocument,depth=0):void {
  const expanded=expandSchema(model,schema), properties=expanded.properties||{};
  const required=new Set(expanded.required||[]), extras=element('div','','optional-fields');
  const render=():void=>{
    clear(host);
    const merge=path.endsWith('/merge')&&'flat' in properties&&'as-is' in properties;
    if(merge) {
      const grouping=select(host,'Gliederung',{'as-is':'Gruppen beibehalten',flat:'Flache Anforderungsliste',custom:'Eigene Gruppen'},'custom' in draft?'custom':'as-is' in draft?'as-is':'flat');
      grouping.addEventListener('change',()=>{delete draft['as-is'];delete draft.flat;delete draft.custom;draft[grouping.value]=grouping.value==='as-is'?true:{};changed();render();});
    }
    const priority=['title','system-name','name','label','control-id','param-id','description','statement','prose','values','target','status','implementation-status','methods','start','end','collected','deadline','timing','responsible-roles','responsible-parties','reviewed-controls','parts','statements','by-components','links','rlinks','remarks'];
    const fields=Object.entries(properties).sort(([a],[b])=>(a==='uuid'?1000:priority.includes(a)?priority.indexOf(a):100)-(b==='uuid'?1000:priority.includes(b)?priority.indexOf(b):100));
    for(const [key,definition]of fields) {
      if(!(key in draft)&&!required.has(key))continue;
      if(!(key in draft))draft[key]=blankValue(model,definition,key);
      const spec=expandSchema(model,definition), value=draft[key], label=labelFor(key);
      const container=element('div','','native-field');container.dataset.field=childPointer(path,key);
      const remove=()=>{delete draft[key];changed();render();};
      if(spec.type==='object'||spec.properties) {
        const section=element('details','','native-section');section.open=depth<1 || ['status','implementation-status','target','authorization-boundary'].includes(key);
        section.append(element('summary',label));
        const inner=element('div','','native-fields');section.append(inner);
        renderNativeFields(inner,model,object(value),childPointer(path,key),spec,changed,workspace,doc,depth+1);
        if(!required.has(key))section.append(button(label+' '+wb.remove.toLocaleLowerCase('de'),remove,'quiet'));
        container.append(section);
      } else if(spec.type==='array') {
        const section=element('details','','native-section');section.open=depth<1 && array(value).length<=5&&!['props','links','rlinks'].includes(key);section.append(element('summary',label+' · '+array(value).length));
        const list=element('div','','native-list');section.append(list);let limit=5;
        const show=():void=>{
          clear(list);const values=array(draft[key]), itemSpec=expandSchema(model,spec.items||{});
          values.slice(0,limit).forEach((entry,i)=>{
            const card=element('div','','native-item');
            if(itemSpec.type==='object'||itemSpec.properties)renderNativeFields(card,model,object(entry),childPointer(childPointer(path,key),i),itemSpec,changed,workspace,doc,depth+1);
            else {
              const options=doc?referenceChoices(key,doc,workspace):{};
              const input=Object.keys(options).length?select(card,label+' '+(i+1),{'':wb.select,...options,...(string(entry)&&!options[string(entry)]?{[string(entry)]:string(entry)}:{})},string(entry)):field(card,label+' '+(i+1),string(entry));
              input.addEventListener('input',()=>{values[i]=input.value;changed();});input.addEventListener('change',()=>{values[i]=input.value;changed();});
            }
            card.append(button(wb.remove,()=>{values.splice(i,1);if(!values.length&&!required.has(key)){delete draft[key];changed();render();}else{changed();show();}},'quiet'));list.append(card);
          });
          if(values.length>limit)list.append(button(wb.more,()=>{limit+=10;show();}));
          list.append(button(label+' '+wb.add.toLocaleLowerCase('de'),()=>{values.push(blankValue(model,spec.items||{},key));draft[key]=values;limit=values.length;changed();show();}));
        };
        show();container.append(section);
      }else if(spec.type==='boolean') {
        const input=element('input');input.type='checkbox';input.checked=value===true;const caption=element('label','','choice');caption.append(input,element('span',label));container.append(caption);
        input.addEventListener('change',()=>{draft[key]=input.checked;changed();});
      }else {
        const options=doc?referenceChoices(key,doc,workspace):{};
        const values=spec.enum?.filter(v=>typeof v==='string') as string[]|undefined;
        const enumOptions=values?.length?Object.fromEntries(values.map(v=>[v,wb.nativeValues[v]||v])):undefined;
        const selection=enumOptions||Object.keys(options).length?enumOptions||options:undefined;
        const current=String(value??'');
        const input=selection?select(container,label,{'':wb.select,...selection,...(current&&!selection[current]?{[current]:current}:{})},current):field(container,label,current,required.has(key)?wb.required:'',['description','prose','remarks','statement','usage','adjustment-justification'].includes(key));
        if(['uuid','oscal-version'].includes(key)&&input instanceof HTMLInputElement)input.readOnly=true;
        if((spec.type==='integer'||spec.type==='number')&&input instanceof HTMLInputElement)input.type='number';
        const capture=():void=>{
          if(input.value===''&&!required.has(key)){delete draft[key];}
          else draft[key]=spec.type==='number'||spec.type==='integer'?Number(input.value):input.value;
          changed();
        };
        input.addEventListener('input',capture);input.addEventListener('change',capture);
        if(key==='href'&&workspace.length) {
          const pick=select(container,wb.sources,{'':wb.select,...Object.fromEntries(workspace.map(d=>[encodeURIComponent(d.name),d.name]))},'');
          pick.addEventListener('change',()=>{if(pick.value){input.value=pick.value;capture();}});
        }
      }
      if(key==='uuid'){const technical=element('details','','native-section');technical.append(element('summary','Dokumentierte Kennung'),container);host.append(technical);}else host.append(container);
    }
    const missing=Object.keys(properties).filter(k=>!(k in draft)&&!(merge&&['as-is','flat','custom'].includes(k)));
    if(missing.length) {
      clear(extras);
      const choose=select(extras,wb.optional,{'':wb.select,...Object.fromEntries(missing.map(k=>[k,labelFor(k)]))},'');
      extras.append(button(wb.add,()=>{if(!choose.value)return;draft[choose.value]=blankValue(model,properties[choose.value],choose.value);changed();render();}));
      host.append(extras);
    }
  };
  render();
}
export function renderEntityEditor(host:HTMLElement,doc:DocumentState,path:string,actions:FormActions,workspace:WorkspaceDocument[]=[]):void {
  const draft=clone(object(valueAt(doc.current.value,path))), form=element('form','','entity-form');
  const model=formModel(doc);
  const error=element('p','','form-error');error.setAttribute('role','alert');error.tabIndex=-1;
  const fields=element('div','','native-fields');
  let capture=():void=>{};
  if(/\/back-matter\/resources\/\d+$/.test(path)) {
    const title=field(fields,'Titel des Nachweises',string(draft.title)), description=field(fields,'Beschreibung',string(draft.description),'',true), location=field(fields,'Fundstelle / DMS-Kennung',string(object(draft.citation).text),'',true), version=field(fields,'Dokumentstand',ownProperty(draft,'document-version'));
    capture=()=>{draft.title=title.value||undefined;draft.description=description.value||undefined;if(location.value)draft.citation={...object(draft.citation),text:location.value};else if(draft.citation){if(Object.keys(object(draft.citation)).every(k=>k==='text'))delete draft.citation;else object(draft.citation).text='';}Object.assign(draft,ownProps(draft,{'document-version':version.value}));};
    for(const input of [title,description,location,version])input.addEventListener('input',()=>actions.draft(true));
    const extra=element('details','','native-section');extra.append(element('summary','Weitere OSCAL-Angaben'));
    const extraFields=element('div');const spec=schemaAt(model,path);
    renderNativeFields(extraFields,model,draft,path,{...spec,properties:Object.fromEntries(Object.entries(spec.properties||{}).filter(([k])=>!['title','description','citation','props'].includes(k)))},()=>actions.draft(true),workspace,doc);
    extra.append(extraFields);fields.append(extra);
  }else renderNativeFields(fields,model,draft,path,schemaAt(model,path),()=>actions.draft(true),workspace,doc);
  const save=element('button',wb.save,'primary');save.type='submit';save.disabled=doc.readOnly;
  const set=element('fieldset','','native-fieldset');set.disabled=doc.readOnly;set.append(fields);form.append(error,set,save);
  if(doc.readOnly)form.prepend(element('p',wb.readonly,'notice'));
  form.addEventListener('submit',event=>{event.preventDefault();try{capture();saveEntity(doc,path,draft);actions.draft(false);actions.changed();}catch(e){error.textContent=e instanceof Error?e.message:String(e);error.focus();}});
  host.append(form);
}
