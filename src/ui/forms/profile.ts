import { DocumentState } from '../../core/changes/state';
import { object, array, string, type ObjectValue } from '../../core/domain/model';
import { catalogControls, resolveProfile, selection } from '../../core/domain/profile';
import { resolveUri } from '../../core/references/resolve';
import { saveEntity } from '../../core/domain/workflow';
import { button, element, clear } from '../components/dom';
import { field } from './inputs';
import type { FormActions } from './native';

export function renderProfileSelection(host:HTMLElement,doc:DocumentState,workspace:DocumentState[],actions:FormActions):void {
  array(object(doc.current.value.profile).imports).map(object).forEach((directive,index)=>{
    const uri=string(directive.href), source=resolveUri(doc,uri,workspace,true).targetDocument;
    const section=element('section','','profile-selection');section.append(element('h4','Anforderungen auswählen · Quelle '+(index+1)),element('p',source?.name||uri,'subtle'));
    if(!source){section.append(element('p','Ordnen Sie die Quelldatei im Überblick zu.','notice'));host.append(section);return;}
    const result=resolveProfile(source,workspace);if(!result.catalog){section.append(element('p',result.issues.join(' '),'notice'));host.append(section);return;}
    const entries=catalogControls(object(result.catalog.current.value.catalog)), selected=new Set([...selection(entries,directive)].map(v=>string(v.id)));
    const search=field(section,'Anforderungen in Quelle '+(index+1)+' suchen','');
    const summary=element('p','','subtle'),list=element('div','','profile-picks'),actionsBar=element('div','','form-actions');let page=0;
    const show=():void=>{
      clear(list);summary.textContent=selected.size+' von '+entries.length+' Anforderungen ausgewählt';
      const visible=entries.filter(e=>(string(e.value.id)+' '+string(e.value.title)+' '+e.group).toLocaleLowerCase('de').includes(search.value.toLocaleLowerCase('de')));
      for(const entry of visible.slice(page*50,(page+1)*50)) {
        const label=element('label','','profile-choice'),input=element('input');input.type='checkbox';input.checked=selected.has(string(entry.value.id));input.disabled=doc.readOnly;
        label.append(input,element('span',string(entry.value.id)+' · '+string(entry.value.title)));input.addEventListener('change',()=>{const id=string(entry.value.id);if(input.checked)selected.add(id);else selected.delete(id);actions.draft(true);summary.textContent=selected.size+' von '+entries.length+' Anforderungen ausgewählt';});list.append(label);
      }
      const nav=element('div','','pager'),back=button('Vorherige Anforderungen',()=>{page--;show();}),next=button('Weitere Anforderungen',()=>{page++;show();});
      back.disabled=page===0;next.disabled=(page+1)*50>=visible.length;nav.append(back,next);list.append(nav);
    };
    search.addEventListener('input',()=>{page=0;show();});
    const all=button('Alle auswählen',()=>{entries.forEach(e=>selected.add(string(e.value.id)));actions.draft(true);show();}),none=button('Auswahl leeren',()=>{selected.clear();actions.draft(true);show();});
    all.disabled=none.disabled=doc.readOnly;
    const apply=button('Auswahl übernehmen',()=>{
      try {
        const next:ObjectValue={...directive};delete next['include-all'];delete next['include-controls'];delete next['exclude-controls'];
        const included=entries.filter(e=>selected.has(string(e.value.id))).map(e=>string(e.value.id)),excluded=entries.filter(e=>!selected.has(string(e.value.id))).map(e=>string(e.value.id));
        if(!included.length)throw new Error('Wählen Sie mindestens eine Anforderung aus.');
        if(included.length===entries.length)next['include-all']={};else {next['include-controls']=[{'with-ids':included}];if(excluded.length)next['exclude-controls']=[{'with-ids':excluded}];}
        saveEntity(doc,'/profile/imports/'+index,next);actions.draft(false);actions.changed();
      }catch(e){actions.report(e);}
    },'primary');apply.disabled=doc.readOnly;actionsBar.append(all,none,apply);section.append(summary,list,actionsBar);show();host.append(section);
  });
}
