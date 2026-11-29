import { DocumentState } from '../../core/changes/state';
import { object, array, string, safeName } from '../../core/domain/model';
import { workflowDocument, schemaAt, type ModelName } from '../../core/domain/workflow';
import { validateDocument, validateSchema } from '../../core/validation/validate';
import { parseDocument } from '../../core/json/document';
import { renderNativeFields } from './native';
import { button, clear, element } from '../components/dom';
import { field, select } from './inputs';
import { wb } from '../i18n/de';
export function renderWorkflowWizard(host:HTMLElement,workspace:DocumentState[],kind:ModelName,source:DocumentState|undefined,done:(name:string,text:string)=>void,cancel:()=>void,draft:(value:boolean)=>void):void {
  let step=0, title='',organization='',version='1.0',name='',description='',filename=kind+'.json',selected=source?.name||'',candidate:Record<string,unknown>|undefined;
  let candidateInput='';
  const steps=['Dokument und Grundlage','Geltungsbereich','Fachliche Angaben','Prüfen und erstellen'];
  const requiredSource:Record<string,string[]>={profile:['catalog','profile'],'system-security-plan':['catalog','profile'],'assessment-plan':['system-security-plan'],'assessment-results':['assessment-plan'],'plan-of-action-and-milestones':['system-security-plan']};
  const sources=workspace.filter(d=>requiredSource[kind]?.includes(d.identity.model)&&!d.forcedReadOnly);
  if(!sources.some(d=>d.name===selected))selected=sources[0]?.name||'';
  const defaultNames:Record<string,string>={profile:'profil.json','system-security-plan':'sicherheitskonzept.json','assessment-plan':'pruefplan.json','assessment-results':'pruefergebnisse.json','plan-of-action-and-milestones':'massnahmen.json'};
  filename=defaultNames[kind]||filename;
  let suffix=2;const base=filename;while(workspace.some(d=>d.name.toLowerCase()===filename.toLowerCase()))filename=base.replace('.json','-'+suffix+++'.json');
  const render=():void=>{
    clear(host);host.append(element('h2',wb.models[kind]+' erstellen'));
    const progress=element('ol','','wizard-steps');steps.forEach((name,i)=>{const item=element('li',(i+1)+'. '+name,i===step?'current':'');if(i===step)item.setAttribute('aria-current','step');progress.append(item);});host.append(progress);
    const form=element('form','','wizard-form'), error=element('p','','form-error');error.setAttribute('role','alert');error.tabIndex=-1;form.append(error);
    let capture=():void=>{};
    if(step===0) {
      const t=field(form,wb.title,title), org=field(form,wb.organization,organization), ver=field(form,wb.version,version), fn=field(form,wb.filename,filename), pick=select(form,wb.source,{'':wb.select,...Object.fromEntries(sources.map(d=>[d.name,d.name]))},selected);
      capture=()=>{title=t.value;organization=org.value;version=ver.value;filename=fn.value;selected=pick.value;};
      if(!sources.length)form.append(element('p','Öffnen Sie zuerst '+(kind==='assessment-results'?'einen Prüfplan':kind==='assessment-plan'||kind==='plan-of-action-and-milestones'?'ein Sicherheitskonzept':'einen Katalog oder ein Profil')+'.','notice'));
    }else if(step===1) {
      const n=field(form,kind==='system-security-plan'?wb.systemName:wb.labels.title,name), desc=field(form,wb.scope,description,'Beschreiben Sie den fachlichen Inhalt und seine Abgrenzung.',true);
      capture=()=>{name=n.value;description=desc.value;};
    }else if(step===2&&candidate) {
      form.append(element('p','Prüfen und ergänzen Sie die fachlichen Angaben. Bewertungen beginnen mit „Nicht bewertet“; fehlende Angaben bleiben sichtbar.'));
      const fields=element('div','','native-fields'), doc=new DocumentState(filename,JSON.stringify(candidate));
      renderNativeFields(fields,kind,object(candidate[kind]),'/'+kind,schemaAt(kind,'/'+kind),()=>draft(true),workspace,doc);form.append(fields);
    }else if(candidate) {
      const text=JSON.stringify(candidate,null,2)+'\n', doc=new DocumentState(filename,text), issues=validateDocument(doc,[...workspace,doc]);
      const data=object(candidate[kind]), metadata=object(data.metadata);
      form.append(element('h3','Angaben prüfen'),element('p',string(metadata.title)+' · '+filename));
      const list=element('dl','','summary-list');
      for(const [label,value]of [[wb.models[kind],name],[wb.source,selected],[wb.organization,organization],[wb.scope,description]])list.append(element('dt',label),element('dd',value||'—'));
      form.append(list,element('p',issues.filter(i=>i.severity==='error').length+' Fehler · '+issues.filter(i=>i.severity==='warning').length+' Warnungen'));
      for(const issue of issues.slice(0,15))form.append(element('p',issue.message+' · '+issue.pointer,'subtle'));
      if(kind==='system-security-plan')form.append(element('p',array(object(data['control-implementation'])['implemented-requirements']).length+' Anforderungen werden in das Sicherheitskonzept übernommen.'));
    }
    const actions=element('div','','form-actions');
    if(step>0)actions.append(button(wb.back,()=>{capture();step--;render();}));
    const next=element('button',step===3?wb.create:wb.next,'primary');next.type='submit';actions.append(next,button(wb.cancel,cancel));form.append(actions);
    form.addEventListener('input',()=>draft(true));form.addEventListener('change',()=>draft(true));
    form.addEventListener('submit',event=>{event.preventDefault();try{
      capture();
      if(step===0){safeName(filename);if(!title.trim()||!version.trim())throw new Error('Dokumenttitel und Version sind erforderlich.');if(!selected)throw new Error('Bitte eine Grundlage auswählen.');if(workspace.some(d=>d.name.toLowerCase()===filename.toLowerCase()))throw new Error('Der Dateiname ist bereits geöffnet.');}
      if(step===1){const key=JSON.stringify({kind,title,organization,version,name,description,selected});if(key!==candidateInput){candidate=workflowDocument({kind,title,organization,version,name,description,source:workspace.find(d=>d.name===selected)},workspace);candidateInput=key;}}
      if(step>=2&&candidate){const errors=validateSchema(parseDocument(JSON.stringify(candidate))).filter(i=>i.severity==='error');if(errors.length)throw new Error('Angaben prüfen: '+errors[0].pointer+' – '+errors[0].message);}
      if(step===3&&candidate){done(filename,JSON.stringify(candidate,null,2)+'\n');return;}
      step++;render();
    }catch(e){error.textContent=e instanceof Error?e.message:String(e);error.focus();}});
    host.append(form);
  };render();
}
