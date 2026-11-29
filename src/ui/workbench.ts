import { DocumentState } from '../core/changes/state';
import { object, array, string, ownProperty, statuses, uuid, append, valueAt, type ObjectValue } from '../core/domain/model';
import { buildConcept, emptyFilter, filterRequirements, fulfillment, hasEvidence, entityKey, type ConceptFilter, type EntityKind, type Requirement } from '../core/domain/concept';
import { schemaAt, blankValue, saveEntity, assessSystem, ownProps, previewComponents, applyComponentTransfer, addObjective, linkEvidence, planRisk, type ModelName } from '../core/domain/workflow';
import { resolvedCatalogText } from '../core/domain/profile';
import { resolveReferences, type WorkspaceDocument } from '../core/references/resolve';
import { validateSchema } from '../core/validation/validate';
import { detect } from '../core/oscal/detect';
import { renderNativeFields, renderEntityEditor, formModel } from './forms/native';
import { renderProfileSelection } from './forms/profile';
import { field, select, choices } from './forms/inputs';
import { button, clear, element } from './components/dom';
import { renderBars, renderGraph } from './visuals';
import { wb } from './i18n/de';
import type { Attachment } from '../core/domain/package';

export interface WorkbenchState {section:keyof typeof wb.sections;surface:keyof typeof wb.view;filter:ConceptFilter;selected:string;context:string;kind:string;page:number;depth:number;relationType:string;zoom:number;addition?:{doc:DocumentState;path:string;value:ObjectValue};transfer?:DocumentState}
export const newWorkbenchState=():WorkbenchState=>({section:'overview',surface:'table',filter:emptyFilter(),selected:'',context:'',kind:'',page:0,depth:2,relationType:'',zoom:1});
export interface WorkbenchActions {changed:()=>void;report:(error:unknown)=>void;draft:(v:boolean)=>void;leave:()=>boolean;focus:(doc:DocumentState)=>void;create:(kind:ModelName,source?:DocumentState)=>void;created:(name:string,text:string)=>void;reportDownload:(filtered:boolean)=>void;attach:(doc:DocumentState,path:string)=>void;downloadAttachment:(attachment:Attachment)=>void;attachments:Attachment[]}
const selectable:Record<string,string>={...wb.kinds};
export function renderWorkbench(host:HTMLElement,active:DocumentState,workspace:DocumentState[],state:WorkbenchState,actions:WorkbenchActions):void {
  const context=workspace.find(d=>d.name===state.context)||active, concept=buildConcept(context,workspace), requirements=filterRequirements(concept,state.filter);
  if(!state.context)state.context=(concept.ssp||context).name;
  const redraw=():void=>{clear(host);renderWorkbench(host,active,workspace,state,actions);};
  const selectEntity=(key:string):void=>{
    if(!actions.leave())return;
    if(key.startsWith('group::')){state.filter.group=key.slice(7);state.selected='';state.section='requirements';redraw();return;}
    if(key.startsWith('kind::')){const kind=key.slice(6) as EntityKind;state.selected='';state.kind=kind;state.section=['control','mapping','profile','document'].includes(kind)?'requirements':['risk','action'].includes(kind)?'risks':['observation','finding','plan','result','task'].includes(kind)?'assessments':kind==='evidence'?'evidence':'implementation';state.surface='table';state.page=0;redraw();return;}
    state.selected=key;state.addition=undefined;
    const entity=concept.entities.find(e=>e.key===key), requirement=concept.requirements.find(r=>r.key===key);
    const doc=(requirement?concept.ssp:entity?.doc) as DocumentState|undefined;if(doc&&workspace.includes(doc))actions.focus(doc);
    redraw();
  };
  const contextBar=element('div','','concept-header');
  const systems=workspace.filter(d=>d.identity.model==='system-security-plan');
  const available=[...new Set([context,...systems])], contextInput=select(contextBar,wb.concept,Object.fromEntries(available.map(d=>[d.name,string(object(object(d.current.value[d.identity.model]).metadata).title)||d.name])),context.name);
  contextInput.addEventListener('change',()=>{if(!actions.leave()){contextInput.value=context.name;return;}state.context=contextInput.value;state.selected='';state.filter=emptyFilter();redraw();});
  contextBar.append(button(wb.createConcept,()=>{if(actions.leave())actions.create('system-security-plan',active);},'quiet'));
  contextBar.append(button(wb.report,()=>{if(actions.leave())actions.reportDownload(false);}));
  if(concept.ssp)contextBar.append(button(wb.models['assessment-plan']+' erstellen',()=>actions.create('assessment-plan',concept.ssp as DocumentState)),button(wb.models['plan-of-action-and-milestones']+' erstellen',()=>actions.create('plan-of-action-and-milestones',concept.ssp as DocumentState)));
  host.append(contextBar);
  const navigation=element('nav','','workbench-nav');navigation.setAttribute('aria-label','Arbeitsbereiche');
  for(const [key,label]of Object.entries(wb.sections)) {
    const tab=button(label,()=>{if(!actions.leave())return;state.section=key as WorkbenchState['section'];state.kind='';state.selected='';state.addition=undefined;state.page=0;redraw();});tab.setAttribute('aria-pressed',String(state.section===key));navigation.append(tab);
  }host.append(navigation);
  if(state.section==='overview') {
    const h=element('div','','concept-overview');
    const counts=fulfillment(concept.requirements), stats=element('div','','stats');
    const missingEvidence=concept.requirements.filter(r=>r.status!=='not-applicable'&&!hasEvidence(concept,r)).length, openRisks=concept.entities.filter(e=>e.kind==='risk'&&e.value.status!=='closed').length, notAssessed=concept.requirements.filter(r=>r.status==='not-assessed').length;
    const version=concept.ssp instanceof DocumentState?concept.ssp.identity.version:context instanceof DocumentState?context.identity.version:'';
    const figures:[string,string,string][]=[['total',String(counts.total),wb.total],['fulfilled',counts.fulfilled+' / '+counts.total,wb.fulfilled],['rate',concept.ssp&&concept.baselineComplete?(counts.percent===null?'—':counts.percent.toLocaleString('de',{maximumFractionDigits:1})+' %'):'—',wb.fulfillmentRate],['risks',String(openRisks),wb.openRisks],['evidence',String(missingEvidence),wb.missingEvidence],['version',version||'—',wb.oscalVersion]];
    for(const [key,number,label]of figures){const item=element('div','','stat');item.dataset.stat=key;item.append(element('strong',number),element('span',label));stats.append(item);}h.append(stats);
    const missing=concept.documents.flatMap(doc=>resolveReferences(doc,workspace).filter(r=>['external','missing','ambiguous'].includes(r.status)&&(r.pointer.endsWith('/source')||r.pointer.endsWith('/href'))).map(ref=>({doc,ref})));
    const sourceList=element('section','','overview-panel overview-documents'), sourceHead=element('div','','overview-panel-header');sourceHead.append(element('h3',wb.linkedDocuments),element('span',String(concept.documents.length),'count'));sourceList.append(sourceHead);
    for(const doc of concept.documents){
      const model=detectModel(doc), entities=concept.entities.filter(e=>e.doc===doc);let metric='';
      if(['catalog','profile','system-security-plan'].includes(model))metric=counts.total+' Anf.';
      else if(model==='component-definition')metric=entities.filter(e=>e.kind==='component').length+' Komp.';
      else if(model==='assessment-results')metric=entities.filter(e=>e.kind==='finding').length+' Befunde';
      else if(model==='plan-of-action-and-milestones')metric=entities.filter(e=>e.kind==='action').length+' Maßn.';
      else if(model==='mapping-collection')metric=entities.filter(e=>e.kind==='mapping').length+' Zuord.';
      const row=element('div','','overview-document-row');row.append(button(string(object(object(doc.current.value[model]).metadata).title)||doc.name,()=>selectEntity(entityKey(doc,'/'+model)),'quiet'),element('span',wb.modelCodes[model],'document-kind'),element('span',metric,'document-metric'));sourceList.append(row);
    }
    const bindings=element('details','','reference-bindings');bindings.append(element('summary',missing.length+' Verweise zuordnen'));
    for(const {doc,ref}of missing.slice(0,15)) {
      if(!(doc instanceof DocumentState))continue;
      const row=element('div','','reference-binding');row.append(element('p',doc.name+' · '+ref.value));
      const pick=select(row,wb.sources,{'':wb.select,...Object.fromEntries(workspace.filter(d=>d!==doc).map(d=>[d.name,d.name]))},'');
      row.append(button(wb.bind,()=>{if(!pick.value)return;const target=workspace.find(d=>d.name===pick.value)!;doc.bindings.set(ref.value,target);actions.changed();}));bindings.append(row);
    }
    if(missing.length){bindings.append(element('p',wb.bindingHint,'subtle'));sourceList.append(bindings);}
    const clarify=element('section','','overview-panel overview-clarify'), clarifyRows=element('div','','overview-list'), clarifications:[string,string?,(()=>void)?][]=[];
    if(missingEvidence)clarifications.push([missingEvidence+' Anforderungen ohne Nachweisangabe','Anzeigen',()=>{state.filter.evidence='missing';state.section='requirements';state.surface='table';redraw();}]);
    if(missing.length)clarifications.push([missing.length+' Verweise ohne zugeordnete Quelldatei','Zuordnen',()=>{bindings.open=true;bindings.querySelector<HTMLSelectElement>('select')?.focus();}]);
    if(notAssessed)clarifications.push([notAssessed+' Anforderungen noch nicht bewertet','Anzeigen',()=>{state.filter.status='not-assessed';state.section='requirements';state.surface='table';redraw();}]);
    clarifications.push([concept.baselineComplete?'Anforderungsgrundlage vollständig aufgelöst':'Anforderungsgrundlage noch unvollständig']);
    const clarifyHead=element('div','','overview-panel-header');clarifyHead.append(element('h3',wb.toClarify),element('span',String(clarifications.filter(([,label])=>label).length),'count'));clarify.append(clarifyHead);
    for(const [text,label,action]of clarifications){const row=element('div','','overview-list-row');row.append(element('span',text));if(label&&action)row.append(button(label,action,'quiet'));clarifyRows.append(row);}clarify.append(clarifyRows);
    const chart=element('section','','overview-panel overview-chart'), chartHead=element('div','','overview-panel-header'), views=element('div','','overview-view-switch');chartHead.append(element('h3',wb.groupFulfillment));
    for(const surface of ['charts','table','graph'] as const){const control=button(wb.view[surface],()=>{if(surface==='charts')return;state.section='requirements';state.surface=surface;redraw();});control.setAttribute('aria-pressed',String(surface==='charts'));views.append(control);}chartHead.append(views);chart.append(chartHead);
    const overviewRequirements=concept.requirements.map(r=>{const group=r.group.split(' / ')[0]||r.group;return {...r,group,groupId:group} as Requirement;});
    renderBars(chart,concept,overviewRequirements,(group,status)=>{state.filter.group=group;state.filter.status=status;state.section='requirements';state.surface='table';redraw();},true);
    const side=element('div','','overview-side');side.append(clarify,sourceList);const dashboard=element('div','','overview-dashboard');dashboard.append(chart,side);h.append(dashboard);
    if(concept.problems.length){const list=element('ul','','notice');for(const text of concept.problems.slice(0,20))list.append(element('li',text));h.append(list);}host.append(h);return;
  }
  const section=element('div','','workbench-section');
  const title=element('div','','section-heading');title.append(element('h3',wb.sections[state.section]));
  if(state.section==='requirements') {
    title.append(button(wb.models.profile+' erstellen',()=>actions.create('profile',concept.baselines[0]?.sources[0] as DocumentState||active)));
    title.append(button(state.kind==='references'?'Anforderungen anzeigen':'Profile & Mappings',()=>{if(!actions.leave())return;state.kind=state.kind==='references'?'':'references';redraw();}));
  }
  if(state.section==='implementation') {
    const templates=workspace.filter(d=>d.identity.model==='component-definition');
    if(concept.ssp&&templates.length){const pick=select(title,wb.models['component-definition'],Object.fromEntries(templates.map(d=>[d.name,d.name])),templates[0].name);title.append(button(wb.transfer,()=>{if(!actions.leave())return;state.transfer=workspace.find(d=>d.name===pick.value);redraw();}));}
    title.append(button(wb.models['component-definition']+' erstellen',()=>actions.create('component-definition')));
  }
  if(state.section==='assessments') {
    if(!concept.ssp)title.append(button(wb.models['assessment-plan']+' erstellen',()=>actions.create('assessment-plan')));
    const plans=workspace.filter(d=>d.identity.model==='assessment-plan'&&concept.documents.includes(d));
    if(plans.length){const pick=select(title,wb.models['assessment-plan'],Object.fromEntries(plans.map(d=>[d.name,d.name])),plans[0].name);title.append(button(wb.models['assessment-results']+' erstellen',()=>actions.create('assessment-results',workspace.find(d=>d.name===pick.value))));}
  }
  if(state.section==='risks'&&!concept.ssp)title.append(button(wb.models['plan-of-action-and-milestones']+' erstellen',()=>actions.create('plan-of-action-and-milestones')));
  section.append(title);
  const split=element('div','','workbench-split'), content=element('div','','workbench-primary'), inspector=element('aside','','workbench-inspector');inspector.setAttribute('aria-label','Bearbeitungsformular');
  split.append(content,inspector);section.append(split);host.append(section);
  if(state.section==='requirements') {
    if(state.kind==='references') {
      const list=element('div','','source-list');
      for(const e of concept.entities.filter(e=>e.kind==='profile'||e.kind==='mapping'))list.append(button(e.title+' · '+e.doc.name,()=>selectEntity(e.key),'source-row'));
      list.append(button('Mapping erstellen',()=>actions.create('mapping-collection')));content.append(list);
    }else if(state.section==='requirements') {
      const filters=element('div','','concept-filters'), search=field(filters,wb.query,state.filter.query);
      if(search instanceof HTMLInputElement)search.type='search';
      const group=select(filters,wb.labels.group,{'':wb.allGroups,...Object.fromEntries(concept.requirements.map(r=>[r.groupId,r.group.split(' / ')[0]]))},state.filter.group);
      const component=select(filters,wb.labels.component,{'':wb.allComponents,...Object.fromEntries(concept.entities.filter(e=>e.kind==='component'&&e.doc===concept.ssp).map(e=>[e.id,e.title]))},state.filter.component);
      const owner=select(filters,wb.labels.owner,{'':wb.allOwners,...Object.fromEntries(concept.requirements.filter(r=>r.owner).map(r=>[r.owner,r.owner]))},state.filter.owner);
      const status=select(filters,wb.labels.status,{'':wb.allStatuses,...statuses},state.filter.status);
      const evidence=select(filters,wb.labels.evidence,{'':wb.allEvidence,missing:wb.missingEvidence,present:wb.withEvidence},state.filter.evidence);
      let timer:ReturnType<typeof setTimeout>;
      search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!actions.leave())return;state.filter.query=search.value;state.page=0;redraw();const input=host.querySelector<HTMLInputElement>('input[type=search]');input?.focus();input?.setSelectionRange(search.value.length,search.value.length);},220);});
      for(const [key,input]of [['group',group],['component',component],['owner',owner],['status',status],['evidence',evidence]] as const)input.addEventListener('change',()=>{if(!actions.leave())return;state.filter[key]=input.value;state.page=0;redraw();});
      filters.append(button(wb.reset,()=>{if(!actions.leave())return;state.filter=emptyFilter();state.page=0;redraw();}));content.append(filters);
      const views=element('div','','tabs compact');
      for(const [key,label]of Object.entries(wb.view)){const b=button(label,()=>{if(!actions.leave())return;state.surface=key as WorkbenchState['surface'];redraw();});b.setAttribute('aria-pressed',String(key===state.surface));views.append(b);}content.append(views);
      content.append(element('p',requirements.length+' '+wb.shown+' · '+concept.requirements.length+' '+wb.total,'subtle'));
      if(!concept.baselineComplete)content.append(element('p',wb.baselineMissing,'notice'));
      if(state.surface==='charts')renderBars(content,concept,requirements,(group,status)=>{if(!actions.leave())return;state.filter.group=group;state.filter.status=status;state.surface='table';state.page=0;redraw();});
      else if(state.surface==='graph') {
        const options=element('div','','graph-controls'), depth=select(options,wb.neighborhood,{'1':'1','2':'2','3':'3','4':'4'},String(state.depth)), type=select(options,wb.relationType,{'':wb.allRelations,implementation:wb.sections.implementation,evidence:wb.sections.evidence,assessment:wb.sections.assessments,risk:wb.sections.risks,mapping:wb.models['mapping-collection'],reference:'Verweise'},state.relationType);
        depth.addEventListener('change',()=>{state.depth=Number(depth.value);redraw();});type.addEventListener('change',()=>{state.relationType=type.value;redraw();});
        options.append(button(wb.zoomIn,()=>{state.zoom=Math.min(2,state.zoom+.2);redraw();}),button(wb.zoomOut,()=>{state.zoom=Math.max(.5,state.zoom-.2);redraw();}),button(wb.graphReset,()=>{if(!actions.leave())return;state.zoom=1;state.selected='';state.relationType='';redraw();}));content.append(options);
        renderGraph(content,concept,requirements,{depth:state.depth,type:state.relationType,zoom:state.zoom,selected:state.selected,choose:selectEntity});
      }else {
        const table=element('table','','requirements-table'), head=element('thead'), header=element('tr');for(const label of [wb.labels.id,wb.labels.title,wb.labels.status,wb.labels.owner])header.append(element('th',label));head.append(header);
        const body=element('tbody'), pages=Math.max(1,Math.ceil(requirements.length/50));state.page=Math.min(state.page,pages-1);
        for(const r of requirements.slice(state.page*50,(state.page+1)*50)) {
          const row=element('tr');row.className=state.selected===r.key?'selected-row':'';row.dataset.requirement=r.id;
          const id=element('td');id.append(button(r.id,()=>selectEntity(r.key),'requirement-link'));const name=element('td',r.title), statusCell=element('td'), ownerCell=element('td');
          if(concept.ssp instanceof DocumentState&&!concept.ssp.readOnly) {
            const input=select(statusCell,r.id+' '+wb.labels.status,statuses,r.status), owner=field(ownerCell,r.id+' '+wb.labels.owner,r.owner);
            input.addEventListener('change',()=>{if(!actions.leave()){input.value=r.status;return;}state.selected=r.key;actions.focus(concept.ssp as DocumentState);redraw();const target=host.querySelector<HTMLInputElement>('.workbench-inspector input[value=\"'+input.value+'\"]');if(target){target.checked=true;target.dispatchEvent(new Event('change',{bubbles:true}));target.focus();}});
            owner.addEventListener('change',()=>{if(!actions.leave())return;try{const ssp=concept.ssp as DocumentState;if(r.assessment){saveEntity(ssp,r.assessment.path,ownProps(r.assessment.value,{'responsible-team':owner.value}));}else append(ssp,'/system-security-plan/control-implementation/implemented-requirements',ownProps({uuid:uuid(),'control-id':r.id},{'assessment-status':'not-assessed','responsible-team':owner.value}));actions.changed();}catch(e){actions.report(e);}});
          }else{statusCell.append(element('span',concept.ssp?statuses[r.status]:'—','status-pill status-'+r.status));ownerCell.textContent=r.owner||'—';}
          row.addEventListener('click',event=>{if(!(event.target instanceof Element)||event.target.closest('button,input,select,label'))return;selectEntity(r.key);});
          row.append(id,name,statusCell,ownerCell);body.append(row);
        }
        table.append(element('caption',wb.sections.requirements,'sr-only'),head,body);const scroll=element('div','','table-scroll');scroll.append(table);content.append(scroll);
        if(!requirements.length)content.append(element('p',wb.noRows));
        const pager=element('div','','pager'), prev=button('Zurück',()=>{state.page--;redraw();}),next=button(wb.next,()=>{state.page++;redraw();});prev.disabled=state.page===0;next.disabled=state.page>=pages-1;pager.append(element('span','Seite '+(state.page+1)+' / '+pages),prev,next);content.append(pager);
      }
    }
  }else {
    const kinds:Record<string,EntityKind[]>={implementation:['system','component','inventory','capability','party','role','parameter'],assessments:['plan','result','task','observation','finding'],risks:['risk','action','task'],evidence:['evidence']};
    const visible=concept.entities.filter(e=>kinds[state.section]?.includes(e.kind));
    const toolbar=element('div','','entity-toolbar'), kind=select(toolbar,wb.labels.kind,{'':'Alle Arten',...Object.fromEntries(kinds[state.section].map(k=>[k,selectable[k]]))},state.kind);
    kind.addEventListener('change',()=>{if(!actions.leave())return;state.kind=kind.value;state.page=0;redraw();});
    const add=button(wb.add,()=>{if(actions.leave())showAdd();});toolbar.append(add);content.append(toolbar);
    const table=element('table'), head=element('thead'), row=element('tr');for(const title of [wb.labels.kind,wb.labels.title,wb.labels.document])row.append(element('th',title));head.append(row);
    const body=element('tbody'), entries=visible.filter(e=>!state.kind||state.kind===e.kind);
    for(const entity of entries.slice(state.page*50,(state.page+1)*50)){const row=element('tr'), title=element('td');title.append(button(entity.title,()=>selectEntity(entity.key),'entity-link'));row.append(element('td',wb.kinds[entity.kind]),title,element('td',entity.doc.name));row.addEventListener('click',event=>{if(!(event.target instanceof Element)||event.target.closest('button'))return;selectEntity(entity.key);});body.append(row);}
    table.append(head,body);content.append(table);if(!entries.length)content.append(element('p',wb.noRows));
    if(entries.length>50){const pager=element('div','','pager'),previous=button('Zurück',()=>{state.page--;redraw();}),next=button(wb.next,()=>{state.page++;redraw();});previous.disabled=state.page===0;next.disabled=(state.page+1)*50>=entries.length;pager.append(previous,next);content.append(pager);}
  }
  function editLock(doc:DocumentState):void {
    if(doc.readOnly&&!doc.forcedReadOnly)inspector.append(button('Bearbeitung erlauben',()=>{doc.setReadOnly(false);actions.focus(doc);redraw();},'primary'));
  }
  function showAdd(forced?:{doc:DocumentState;path:string;value?:ObjectValue}):void {
    const locations:{doc:DocumentState;path:string;kind:string}[]=[];
    const addLocation=(doc:DocumentState,path:string,kind:string):void=>{if(schemaAt(formModel(doc),path).type==='array')locations.push({doc,path,kind});};
    for(const doc of workspace.filter(d=>concept.documents.includes(d))) {
      const base='/'+doc.identity.model;
      if(state.section==='evidence')addLocation(doc,base+'/back-matter/resources','evidence');
      if(state.section==='implementation') {
        addLocation(doc,base+(doc.identity.model==='system-security-plan'?'/system-implementation':'')+'/components','component');
        if(doc.identity.model==='component-definition')addLocation(doc,base+'/capabilities','capability');
        if(doc.identity.model==='system-security-plan')addLocation(doc,base+'/system-implementation/inventory-items','inventory');
        addLocation(doc,base+'/metadata/parties','party');addLocation(doc,base+'/metadata/roles','role');
      }
      if(state.section==='assessments'&&doc.identity.model==='assessment-plan')addLocation(doc,base+'/tasks','task');
      if(doc.identity.model==='assessment-results')array(object(doc.current.value[doc.identity.model]).results).forEach((_r,i)=>{
        const prefix=base+'/results/'+i;
        for(const [key,kind]of Object.entries(state.section==='risks'?{risks:'risk'}:{observations:'observation',findings:'finding'}))if(state.section==='risks'||state.section==='assessments')addLocation(doc,prefix+'/'+key,kind);
      });
      if(state.section==='risks'&&doc.identity.model==='plan-of-action-and-milestones'){addLocation(doc,base+'/risks','risk');addLocation(doc,base+'/poam-items','action');}
    }
    if(forced)locations.splice(0,locations.length,{...forced,kind:'implementation'});
    clear(inspector);inspector.hidden=false;split.classList.add('has-inspector');inspector.append(element('h3',wb.add));
    if(!locations.length){inspector.append(element('p','Erstellen Sie zuerst das zugehörige OSCAL-Dokument.','notice'));return;}
    const choice=select(inspector,wb.labels.document,Object.fromEntries(locations.map((l,i)=>[String(i),wb.kinds[l.kind as EntityKind]+' · '+l.doc.name+(l.path.includes('/results/')?' · Prüfdurchgang '+(Number(l.path.split('/results/')[1].split('/')[0])+1):'')])), '0');
    const formHost=element('div');inspector.append(formHost);
    const render=():void=>{
      clear(formHost);const location=locations[Number(choice.value)], model=formModel(location.doc),spec=schemaAt(model,location.path), value=forced?.value||object(blankValue(model,spec.items||{}));
      state.addition={doc:location.doc,path:location.path,value};
      const form=element('form','','entity-form'), fields=element('fieldset','','native-fieldset');fields.disabled=location.doc.readOnly;
      renderNativeFields(fields,model,value,location.path+'/0',spec.items||{},()=>actions.draft(true),workspace,location.doc);
      const error=element('p','','form-error');error.setAttribute('role','alert');
      const save=element('button',wb.add,'primary');save.type='submit';save.disabled=location.doc.readOnly;form.append(error,fields,save);
      if(location.doc.readOnly)formHost.append(button('Bearbeitung erlauben',()=>{location.doc.setReadOnly(false);render();}));
      form.addEventListener('submit',event=>{event.preventDefault();try{
        const original=location.doc.current.text, candidate=new DocumentState(location.doc.name,original,undefined,true);append(candidate,location.path,value);
        const errors=validateSchema(candidate.current).filter(e=>e.severity==='error');if(errors.length)throw new Error('Angaben prüfen: '+errors[0].pointer+' – '+errors[0].message);
        location.doc.applyText(candidate.current.text,'Eintrag ergänzt');state.selected=entityKey(location.doc,location.path+'/'+(array(valueAt(location.doc.current.value,location.path)).length-1));state.addition=undefined;actions.draft(false);actions.changed();
      }catch(e){error.textContent=e instanceof Error?e.message:String(e);}});
      formHost.append(form);
    };choice.addEventListener('change',()=>{if(actions.leave())render();});render();
  }
  const selectedRequirement=concept.requirements.find(r=>r.key===state.selected), selectedEntity=concept.entities.find(e=>e.key===state.selected);
  if(state.transfer&&concept.ssp instanceof DocumentState) {
    inspector.append(element('h3',wb.transfer),element('p',wb.transferHint));
    try {
      const preview=previewComponents(state.transfer,concept.ssp,workspace);
      const list=element('ul');for(const c of preview.components)list.append(element('li',string(c.title)));inspector.append(list,element('p',preview.requirements.size+' Anforderungen zugeordnet.'));
      if(preview.skipped.length)inspector.append(element('p','Nicht übernommen: '+preview.skipped.join(', '),'notice'));
      editLock(concept.ssp);const apply=button(wb.transferApply,()=>{try{applyComponentTransfer(concept.ssp as DocumentState,preview);state.transfer=undefined;actions.changed();}catch(e){actions.report(e);}});apply.disabled=concept.ssp.readOnly;inspector.append(apply);
    }catch(e){inspector.append(element('p',e instanceof Error?e.message:String(e),'notice'));}
  }else if(selectedRequirement) {
    const r=selectedRequirement;inspector.append(element('h3',r.id+' · '+r.title),element('p',r.catalog.name+' · '+r.group,'subtle'),element('div',r.description,'requirement-text'));
    if(concept.ssp instanceof DocumentState) {
      const ssp=concept.ssp;editLock(ssp);
      const form=element('form','','assessment-form'), error=element('p','','form-error');error.setAttribute('role','alert');
      const fields=element('fieldset','','native-fieldset');fields.disabled=ssp.readOnly;let status=r.status;
      choices(fields,wb.selfAssessment,statuses,status,value=>{status=value;actions.draft(true);});
      const reason=field(fields,wb.reason,r.reason,'',true), owner=field(fields,wb.owner,r.owner), evidence=field(fields,wb.evidence,r.evidence,'',true), remarks=field(fields,wb.remarks,string(r.assessment?.value.remarks),'',true);
      const save=element('button',wb.save,'primary');save.type='submit';save.disabled=ssp.readOnly;form.append(error,fields,save);
      form.addEventListener('input',()=>actions.draft(true));
      form.addEventListener('submit',event=>{event.preventDefault();try{
        if(r.assessment)assessSystem(ssp,r.assessment.path,{status,reason:reason.value,owner:owner.value,evidence:evidence.value,remarks:remarks.value});
        else {if(status!=='not-assessed'&&!reason.value.trim())throw new Error('Eine Begründung ist erforderlich.');const item=ownProps({uuid:uuid(),'control-id':r.id},{'assessment-status':status,'assessment-reason':reason.value,'responsible-team':owner.value,evidence:evidence.value});if(remarks.value)item.remarks=remarks.value;append(ssp,'/system-security-plan/control-implementation/implemented-requirements',item);}
        actions.draft(false);actions.changed();
      }catch(e){error.textContent=e instanceof Error?e.message:String(e);}});
      inspector.append(form,element('h4',wb.implementation));
      for(const implementation of r.implementations){const section=element('section','','implementation-summary');section.append(element('h5',implementation.title),element('p',implementation.description),button('Umsetzung bearbeiten',()=>selectEntity(implementation.key)));const ownStatus=ownProperty(implementation.value,'assessment-status');if(ownStatus)section.append(element('p','Komponentenbewertung: '+(statuses[ownStatus]||ownStatus),'subtle'));inspector.append(section);}
      if(!r.implementations.length)inspector.append(element('p',wb.noImplementation,'subtle'));
      const add=button('Umsetzung ergänzen',()=>{if(!actions.leave())return;if(!r.assessment){actions.report(new Error('Zuerst die Gesamtbewertung übernehmen, um einen Anforderungseintrag anzulegen.'));return;}showAdd({doc:ssp,path:r.assessment.path+'/by-components'});});add.disabled=ssp.readOnly;inspector.append(add);
      if(r.assessment)inspector.append(button('Parameter und Zuordnungen bearbeiten',()=>{if(!actions.leave())return;clear(inspector);renderEntityEditor(inspector,ssp,r.assessment!.path,actions,workspace);}));
      const evidenceList=concept.entities.filter(e=>e.kind==='evidence'&&e.doc instanceof DocumentState);
      if(r.assessment&&evidenceList.length) {
        const related=element('div','','evidence-linker'), pick=select(related,'Nachweis zuordnen',{'':wb.select,...Object.fromEntries(evidenceList.map(e=>[e.key,e.title+' · '+e.doc.name]))},'');
        const link=button('Nachweis zuordnen',()=>{if(!actions.leave())return;try{const e=evidenceList.find(e=>e.key===pick.value);if(!e)throw new Error('Bitte einen Nachweis auswählen.');linkEvidence(ssp,r.assessment!.path,e.doc as DocumentState,e.path);actions.changed();}catch(e){actions.report(e);}});link.disabled=ssp.readOnly;related.append(link);inspector.append(related);
      }
      const results=concept.entities.filter(e=>e.kind==='result'&&e.doc instanceof DocumentState);
      const targets=r.catalog.current.entries.filter(e=>e.key==='id'&&e.pointer.startsWith(r.path+'/parts/')).map(e=>({id:string(e.node.value),part:object(valueAt(r.catalog.current.value,e.pointer.replace(/\/id$/,'')))}));
      if(results.length&&targets.length) {
        const block=element('div','','finding-linker'), result=select(block,'Prüfdurchgang',Object.fromEntries(results.map(e=>[e.key,e.title+' · '+e.doc.name])),results[0].key);
        block.append(button('Prüfbefund dokumentieren',()=>{if(!actions.leave())return;const selected=results.find(e=>e.key===result.value)!;const target=targets.find(t=>t.part.name==='assessment-objective')||targets[0];showAdd({doc:selected.doc as DocumentState,path:selected.path+'/findings',value:{uuid:uuid(),title:r.title,description:'',target:{type:target.part.name==='assessment-objective'?'objective-id':'statement-id','target-id':target.id,status:{state:''}}}});}));inspector.append(block);
      }
      const baseline=concept.baselines.find(b=>b.catalog===r.catalog)?.sources[0];
      if(baseline instanceof DocumentState) {
        const objective=element('details','','native-section');objective.append(element('summary','Prüfziel ergänzen'));
        const id=field(objective,'Prüfzielkennung',r.id.toLowerCase()+'_obj'),text=field(objective,'Prüfziel','','Beschreiben Sie, was bei der Prüfung festgestellt werden soll.',true);
        if(baseline.readOnly&&!baseline.forcedReadOnly)objective.append(button('Bearbeitung der Grundlage erlauben',()=>{baseline.setReadOnly(false);redraw();}));
        for(const input of [id,text])input.addEventListener('input',()=>actions.draft(true));
        objective.append(button('Prüfziel übernehmen',()=>{try{if(baseline.readOnly)throw new Error('Für diese Ergänzung die Bearbeitung von '+baseline.name+' erlauben.');addObjective(baseline,r.id,id.value,text.value,workspace);actions.draft(false);actions.changed();}catch(e){actions.report(e);}}));inspector.append(objective);
      }
    }else if(r.catalog instanceof DocumentState){editLock(r.catalog);renderEntityEditor(inspector,r.catalog,r.path,actions,workspace);}
    else inspector.append(element('p','Diese Anforderung stammt aus einem aufgelösten Profil. Änderungen werden am Profil dokumentiert.','subtle'));
  }else if(selectedEntity) {
    const entity=selectedEntity;inspector.append(element('h3',entity.title),element('p',wb.kinds[entity.kind]+' · '+entity.doc.name,'subtle'));
    if(entity.doc instanceof DocumentState) {
      editLock(entity.doc);
      if(entity.kind==='profile') {
        const resolved=concept.baselines.find(b=>b.sources[0]===entity.doc);
        if(resolved?.complete)inspector.append(button(wb.profileExport,()=>actions.created(resolved.catalog!.name,resolvedCatalogText(resolved))));
        renderProfileSelection(inspector,entity.doc,workspace,actions);
      }
      renderEntityEditor(inspector,entity.doc,entity.path,actions,workspace);
      if(entity.kind==='risk') {
        const plans=workspace.filter(d=>d.identity.model==='plan-of-action-and-milestones'&&concept.documents.includes(d));
        if(plans.length) {
          const section=element('details','','native-section');section.append(element('summary','Maßnahme aus diesem Risiko planen'));
          const target=select(section,'Maßnahmenplan',Object.fromEntries(plans.map(d=>[d.name,d.name])),plans[0].name), title=field(section,'Maßnahmentitel',''),description=field(section,'Maßnahmenbeschreibung','','',true),deadline=field(section,'Fällig am','','Datum, z. B. 2026-12-31');
          section.append(button('Bearbeitung des Maßnahmenplans erlauben',()=>{const plan=plans.find(d=>d.name===target.value)!;plan.setReadOnly(false);}));
          for(const input of [title,description,deadline])input.addEventListener('input',()=>actions.draft(true));
          section.append(button('Maßnahme übernehmen',()=>{try{const plan=plans.find(d=>d.name===target.value)!;planRisk(entity.doc as DocumentState,entity.path,plan,title.value,description.value,deadline.value?deadline.value+'T23:59:59Z':'');actions.draft(false);actions.changed();}catch(e){actions.report(e);}}));inspector.append(section);
        }else inspector.append(button('Maßnahmenplan erstellen',()=>actions.create('plan-of-action-and-milestones',concept.ssp as DocumentState)));
      }
      if(entity.kind==='evidence') {
        const attach=button(wb.attachment,()=>actions.attach(entity.doc as DocumentState,entity.path));attach.disabled=entity.doc.readOnly;inspector.append(attach,element('p',wb.attachmentHint,'subtle'));
        for(const link of array(entity.value.rlinks).map(object)){const file=actions.attachments.find(a=>encodeURI(a.path)===link.href||a.path===link.href);if(file)inspector.append(button(file.name+' · '+wb.attachmentDownload,()=>actions.downloadAttachment(file)));}
      }
    }
  }
  inspector.hidden=!inspector.childNodes.length;
  split.classList.toggle('has-inspector',!inspector.hidden);
  if(!inspector.hidden){const close=button(wb.close,()=>{if(!actions.leave())return;state.selected='';state.transfer=undefined;state.addition=undefined;redraw();},'inspector-close');inspector.prepend(close);}
}
function detectModel(doc:WorkspaceDocument):ModelName {return detect(doc.current).model as ModelName;}
