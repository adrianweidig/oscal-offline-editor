import type { DocumentState } from '../core/changes/state';
import { rows, object, array, string, valueAt, ownProperty, statuses, relationships, assess, update, append, control, component, mappingEntry, required, token, applyCatalog, type Row, type Change } from '../core/domain/model';
import { element, button, clear } from './components/dom';
import { field, select, choices } from './forms/inputs';
import { helpLink } from './help';
import { resolveReferences } from '../core/references/resolve';
import { detect } from '../core/oscal/detect';
export interface TableState { query: string; group: string; status: string; kind: string; page: number; sort: 'id' | 'title' | 'group' | 'status' | 'owner' | 'source' | 'target'; descending: boolean; detail: string }
export const newTableState = (): TableState => ({query:'',group:'',status:'',kind:'',page:0,sort:'id',descending:false,detail:''});
interface Actions { changed: () => void; report: (e:unknown) => void; draft: (v:boolean) => void; leave: () => boolean; navigate: (path:string) => void; apply: () => void }
export function renderTable(host: HTMLElement, state: DocumentState, workspace: DocumentState[], tableState: TableState, actions: Actions): void {
  const all = rows(state), model = state.identity.model;
  if (!tableState.kind) tableState.kind = model === 'component-definition' ? all.some(r => r.kind === 'requirement') ? 'requirement' : 'component' : model === 'catalog' ? 'control' : 'map';
  if (!['catalog','component-definition','mapping-collection'].includes(model)) { host.append(element('p','Bearbeiten Sie dieses Modell im Arbeitsbereich. Metadaten, Struktur und JSON ergänzen die Fachformulare.')); return; }
  const title = {control:'Anforderungen',component:'Komponenten',requirement:'Umsetzung dokumentieren',map:'Zuordnungen'}[tableState.kind] || 'Einträge';
  const heading = element('div','','section-heading'); heading.append(element('h2',title));
  if (model === 'catalog') { const apply=button('Katalog anwenden',actions.apply,'primary'); apply.disabled=state.forcedReadOnly; heading.append(apply); }
  host.append(heading);
  if (model === 'component-definition') {
    const switches = element('div','','tabs compact');
    for (const [kind,label] of Object.entries({requirement:'Umsetzungen',component:'Komponenten'})) { const b = button(label,() => { if (!actions.leave()) return; tableState.kind=kind; tableState.group=''; tableState.status=''; tableState.page=0; tableState.detail=''; clear(host); renderTable(host,state,workspace,tableState,actions); }); b.setAttribute('aria-pressed',String(tableState.kind === kind)); switches.append(b); }
    host.append(switches);
  }
  const toolbar = element('div','','table-toolbar'), query = field(toolbar,'Tabelle durchsuchen',tableState.query);
  if (query instanceof HTMLInputElement) query.type = 'search'; query.id = 'table-search'; toolbar.querySelector('label')!.htmlFor = query.id;
  const subset = all.filter(r => r.kind === tableState.kind), groups: Record<string,string> = {'':tableState.kind === 'requirement' ? 'Alle Komponenten' : tableState.kind === 'map' ? 'Alle Katalogpaare' : 'Alle Gruppen'};
  for (const row of subset) groups[row.group] = row.group;
  const group = select(toolbar,tableState.kind === 'requirement' ? 'Komponente filtern' : tableState.kind === 'map' ? 'Katalogpaar filtern' : 'Gruppe filtern',groups,tableState.group);
  let status: HTMLSelectElement | undefined;
  if (tableState.kind === 'requirement') status = select(toolbar,'Status filtern',{'':'Alle Bewertungen',...statuses},tableState.status);
  const reset = button('Filter zurücksetzen',() => { query.value=''; group.value=''; if (status) status.value=''; tableState.query=''; tableState.group=''; tableState.status=''; tableState.page=0; showRows(); }); toolbar.append(reset); host.append(toolbar);
  const top = element('div','','section-heading'), count = element('p','','subtle'), add = button(tableState.kind === 'requirement' ? 'Anforderungen hinzufügen' : tableState.kind === 'control' ? 'Anforderung hinzufügen' : tableState.kind === 'map' ? 'Zuordnung hinzufügen' : 'Komponente hinzufügen',() => { if (actions.leave()) showAdd(); }); add.disabled = state.readOnly; top.append(count,add); host.append(top);
  const scroller = element('div','','table-scroll'); scroller.tabIndex=0; scroller.setAttribute('role','region'); scroller.setAttribute('aria-label',`${title}: Tabelle`);
  const table = element('table'), caption = element('caption',title,'sr-only'), head = element('thead'), headRow = element('tr'), body = element('tbody'); table.append(caption,head,body); head.append(headRow); scroller.append(table); host.append(scroller);
  const columns: [TableState['sort'],string][] = tableState.kind === 'map' ? [['source','Quelle'],['target','Ziel'],['status','Beziehung']] : tableState.kind === 'requirement' ? [['id','Anforderung'],['group','Komponente'],['status','Bewertung'],['owner','Verantwortlich']] : [['id',tableState.kind === 'component' ? 'Kennung' : 'ID'],['title','Titel'],['group',tableState.kind === 'component' ? 'Typ' : 'Gruppe']];
  const headers = new Map<string,HTMLTableCellElement>();
  for (const [key,label] of columns) { const th = element('th'); th.scope='col'; th.append(button(label,() => { tableState.descending = tableState.sort === key ? !tableState.descending : false; tableState.sort=key; showRows(); })); headRow.append(th); headers.set(key,th); }
  const actionHeader = element('th','Details'); actionHeader.scope='col'; headRow.append(actionHeader);
  const pager = element('div','','pager'), pageLabel = element('span'), prev = button('Vorherige Seite',() => { tableState.page--; showRows(); }), next = button('Nächste Seite',() => { tableState.page++; showRows(); }); pager.append(pageLabel,prev,next); host.append(pager);
  const panel = element('section','','detail-panel'); panel.hidden=true; host.append(panel);
  function showRows(): void {
    clear(body); const term = tableState.query.trim().toLocaleLowerCase('de');
    const selected = subset.filter(r => (!tableState.group || r.group === tableState.group) && (!tableState.status || r.status === tableState.status) && (!term || [r.id,r.title,r.group,r.description,r.owner,r.source,r.target,ownProperty(r.value,'assessment-reason'),ownProperty(r.value,'evidence'),string(r.value.remarks)].join(' ').toLocaleLowerCase('de').includes(term)));
    selected.sort((a,b) => String(a[tableState.sort]).localeCompare(String(b[tableState.sort]),'de',{numeric:true}) * (tableState.descending ? -1 : 1));
    const pages = Math.max(1,Math.ceil(selected.length/50)); tableState.page=Math.min(Math.max(0,tableState.page),pages-1);
    count.textContent=`${selected.length} von ${subset.length} Einträgen`; pageLabel.textContent=`Seite ${tableState.page+1} von ${pages}`; prev.disabled=tableState.page===0; next.disabled=tableState.page===pages-1;
    for (const [key,th] of headers) { if (key === tableState.sort) th.setAttribute('aria-sort',tableState.descending ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort'); }
    for (const row of selected.slice(tableState.page*50,(tableState.page+1)*50)) {
      const tr = element('tr'); tr.dataset.path=row.path;
      for (const [key] of columns) { const cell = element('td'); if (key === 'status') cell.append(element('span',statuses[row.status] || relationships[row.status] || row.status,`status-pill status-${Object.prototype.hasOwnProperty.call(statuses,row.status) ? row.status : 'neutral'}`)); else cell.textContent=String(row[key]) || '—'; if (key === 'id' && row.kind === 'component') cell.className='uuid-cell'; tr.append(cell); }
      const cell = element('td'), open = button('Öffnen',() => { if (!actions.leave()) return; tableState.detail=row.path; showDetail(row,true); }); open.setAttribute('aria-label',`${row.kind === 'map' ? row.source + ' → ' + row.target : row.title || row.id} öffnen`); cell.append(open); tr.append(cell); body.append(tr);
    }
    if (!selected.length) { const tr=element('tr'), td=element('td','Keine passenden Einträge. Passen Sie die Filter an oder ergänzen Sie einen Eintrag.','empty-table'); td.colSpan=columns.length+1; tr.append(td); body.append(tr); }
  }
  query.addEventListener('input',() => { tableState.query=query.value; tableState.page=0; showRows(); });
  group.addEventListener('change',() => { tableState.group=group.value; tableState.page=0; showRows(); });
  status?.addEventListener('change',() => { tableState.status=status!.value; tableState.page=0; showRows(); });
  function startPanel(title: string): HTMLFormElement {
    clear(panel); panel.hidden=false; const h=element('h3',title); h.tabIndex=-1; panel.append(h);
    const form = element('form','','detail-form'); form.noValidate=true; panel.append(form); h.focus(); return form;
  }
  function finish(form: HTMLFormElement, save: () => void, label='Änderungen übernehmen'): void {
    const actionsRow=element('div','','form-actions'), submit=element('button',label,'primary'); submit.type='submit'; submit.disabled=state.readOnly;
    actionsRow.append(submit,button('Details schließen',() => { if (!actions.leave()) return; tableState.detail=''; panel.hidden=true; })); form.append(actionsRow);
    if (state.readOnly) for (const input of form.querySelectorAll('input,textarea,select,fieldset')) { if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.readOnly=true; if (input instanceof HTMLSelectElement || input instanceof HTMLFieldSetElement) input.disabled=true; }
    const error=element('p','','form-error'); error.setAttribute('role','alert'); error.tabIndex=-1; form.prepend(error);
    form.addEventListener('input',() => actions.draft(true)); form.addEventListener('change',() => actions.draft(true));
    form.addEventListener('submit',event => { event.preventDefault(); try { save(); actions.draft(false); actions.changed(); } catch(e) { error.textContent=e instanceof Error ? e.message : String(e); error.focus(); } });
  }
  function showDetail(row: Row, scroll=false): void {
    const form=startPanel(row.kind === 'map' ? `${row.source} → ${row.target}` : row.title || row.id);
    let save = () => {};
    if (row.kind === 'requirement') {
      form.append(element('p',`${row.id} · ${row.source} · ${row.group}`,'subtle'));
      const reference = resolveReferences(state,workspace).find(r => r.pointer === row.path.replace(/\/implemented-requirements\/\d+$/,'/source'));
      const source = reference?.status==='resolved' ? reference.targetDocument : undefined;
      const requirement = source ? rows({current:source.current,identity:detect(source.current)}).filter(r => r.id === row.id && r.kind === 'control') : [];
      if (requirement.length === 1) { const box=element('div','','requirement-text'); box.append(element('h4',requirement[0].title),element('p',requirement[0].description)); form.append(box); }
      else form.append(element('p','Öffnen Sie den zugehörigen Katalog, um den Anforderungstext daneben zu lesen.','notice'));
      let selected=row.status; choices(form,'Umsetzungsstatus',statuses,selected,value => { selected=value; });
      if (!Object.prototype.hasOwnProperty.call(statuses,selected)) form.append(element('p',`Bisheriger eigener Status: ${selected}. Zum Bewerten einen Status auswählen.`,'notice'));
      const description=field(form,'Umsetzung',row.description,'Was ist in diesem Geltungsbereich konkret umgesetzt?',true), reason=field(form,'Begründung',ownProperty(row.value,'assessment-reason'),'Bei bewerteten Anforderungen erforderlich. Beschreiben Sie auch offene Lücken oder die Nichtanwendbarkeit.',true), owner=field(form,'Verantwortliches Team / Person',row.owner), evidence=field(form,'Nachweise',ownProperty(row.value,'evidence'),'Dokumentkennungen, Ablageorte oder Verweise mit Abschnitt und Datum. Inhalte werden nicht abgerufen.',true), remarks=field(form,'Bemerkungen',string(row.value.remarks),'Zusätzliche Hinweise für Bearbeitung und Prüfung.',true);
      save=() => assess(state,row,{status:selected,description:description.value,reason:reason.value,owner:owner.value,evidence:evidence.value,remarks:remarks.value});
    } else if (row.kind === 'control') {
      const id=field(form,'Anforderungskennung',row.id,'Kennungsänderungen können Verweise in anderen Dokumenten betreffen.'), title=field(form,'Anforderungstitel',row.title), desc=field(form,'Anforderungstext',row.description,'Text des ersten Statement-Abschnitts; weitere Inhalte bleiben über die Struktur erreichbar.',true);
      save=() => { const newId=token(id.value); if (all.some(r => r.kind === 'control' && r.id === newId && r.path !== row.path)) throw new Error('Diese Anforderungskennung existiert bereits.'); const parts=array(row.value.parts), index=parts.findIndex(p => object(p).name === 'statement'); const changes:Change[]=[{path:`${row.path}/id`,value:newId},{path:`${row.path}/title`,value:required(title.value,'Titel')}];
        if (index >= 0) changes.push({path:`${row.path}/parts/${index}/prose`,value:required(desc.value,'Anforderungstext')});
        else changes.push({path:parts.length ? `${row.path}/parts/-1` : `${row.path}/parts`,value:parts.length ? {name:'statement',prose:required(desc.value,'Anforderungstext')} : [{name:'statement',prose:required(desc.value,'Anforderungstext')}]});
        update(state,changes,'Anforderung bearbeitet'); };
    } else if (row.kind === 'component') {
      const title=field(form,'Komponentenname',row.title), type=field(form,'Komponententyp',string(row.value.type)), desc=field(form,'Geltungsbereich und Beschreibung',row.description,'',true);
      save=() => update(state,[{path:`${row.path}/title`,value:required(title.value,'Komponentenname')},{path:`${row.path}/type`,value:token(type.value,'Typ')},{path:`${row.path}/description`,value:required(desc.value,'Beschreibung')}],'Komponente bearbeitet');
    } else {
      form.append(element('p',row.group,'subtle'));
      const relation=select(form,'Beziehung',Object.prototype.hasOwnProperty.call(relationships,row.status) ? relationships : {[row.status]:row.status,...relationships},row.status), reason=field(form,'Begründung der Zuordnung',string(row.value.remarks),'',true);
      const source=field(form,'Quellkennungen',row.source,'Kennungen in bestehender Reihenfolge. Für weitere Zuordnungen „Zuordnung hinzufügen“ verwenden.'), target=field(form,'Zielkennungen',row.target);
      save=() => { const changes:Change[]=[{path:`${row.path}/relationship`,value:relation.value},{path:`${row.path}/remarks`,value:required(reason.value,'Begründung')}]; for (const [key,input] of [['sources',source],['targets',target]] as const) { const ids=input.value.split(/[,\s]+/).filter(Boolean); if (ids.length !== array(row.value[key]).length) throw new Error('Die Zahl der Kennungen muss erhalten bleiben. Neue Zuordnungen bitte separat ergänzen; komplexe Mengen über JSON bearbeiten.'); ids.forEach((id,i) => changes.push({path:`${row.path}/${key}/${i}/id-ref`,value:token(id)})); } update(state,changes,'Zuordnung bearbeitet'); };
    }
    finish(form,save);
    const more=element('div','','detail-secondary'); more.append(button('In Struktur öffnen',() => actions.navigate(row.path)));
    const remove=button('Eintrag entfernen',() => { if (!actions.leave() || !confirm('Diesen Eintrag einschließlich seiner Untereinträge entfernen? Bestehende Verweise können dadurch ungültig werden. Rückgängig ist während dieser Sitzung möglich.')) return; try { update(state,[{path:row.path,value:undefined}],'Eintrag entfernt'); tableState.detail=''; actions.changed(); } catch(e) { actions.report(e); } },'danger'); remove.disabled=state.readOnly; more.append(remove); panel.append(more);
    if (scroll) panel.scrollIntoView({block:'nearest'});
  }
  function showAdd(): void {
    tableState.detail=''; const form=startPanel(add.textContent || 'Eintrag hinzufügen');
    if (tableState.kind === 'control') {
      const groups:Record<string,string> = {'/catalog/controls':'Direkt im Katalog',new:'Neue Gruppe anlegen'};
      for (const e of state.current.entries) if (/\/groups\/\d+$/.test(e.pointer)) { const group=object(valueAt(state.current.value,e.pointer)); groups[`${e.pointer}/controls`]=string(group.title ?? group.id); }
      const destination=select(form,'Zielgruppe',groups,'/catalog/controls');
      const newGroup=element('div','','new-group'); newGroup.hidden=true; const groupId=field(newGroup,'Gruppenkennung',''), groupTitle=field(newGroup,'Gruppentitel',''); form.append(newGroup); destination.addEventListener('change',() => { newGroup.hidden=destination.value!=='new'; });
      const id=field(form,'Anforderungskennung',''), title=field(form,'Anforderungstitel',''), desc=field(form,'Anforderungstext','','',true);
      finish(form,() => {
        const value=control(id.value,title.value,desc.value); if (all.some(r => r.kind === 'control' && r.id === value.id)) throw new Error('Diese Kennung existiert bereits.');
        if(destination.value==='new') { const id=token(groupId.value,'Gruppenkennung'); if(state.current.entries.some(e => /\/groups\/\d+\/id$/.test(e.pointer)&&e.node.value===id))throw new Error('Diese Gruppenkennung existiert bereits.'); append(state,'/catalog/groups',{id,title:required(groupTitle.value,'Gruppentitel'),controls:[value]}); }
        else append(state,destination.value,value);
      },'Anforderung hinzufügen');
    } else if (tableState.kind === 'component') {
      const title=field(form,'Komponentenname',''), type=select(form,'Komponententyp',{service:'Dienst',software:'Software',hardware:'Hardware','process-procedure':'Prozess / Verfahren',policy:'Richtlinie'},'service'), desc=field(form,'Geltungsbereich und Beschreibung','','',true);
      finish(form,() => append(state,'/component-definition/components',component(title.value,type.value,desc.value)),'Komponente hinzufügen');
    } else if (tableState.kind === 'requirement') {
      const components:Record<string,string>={}, catalogs:Record<string,string>={}, available=workspace.filter(d => d.identity.model === 'catalog' && !d.forcedReadOnly);
      all.filter(r => r.kind === 'component').forEach(r => components[r.path]=r.title); available.forEach((d,i) => catalogs[String(i)]=d.name);
      if (!Object.keys(components).length || !available.length) { form.append(element('p','Fügen Sie zuerst eine Komponente hinzu und öffnen Sie einen Katalog.')); return; }
      const target=select(form,'Komponente',components,Object.keys(components)[0]), catalog=select(form,'Katalog',catalogs,'0'), ids=field(form,'Anforderungskennungen (optional)','','Leer = alle Anforderungen; bereits vorhandene bleiben erhalten.');
      form.append(helpLink('component')); finish(form,() => applyCatalog(state,target.value,available[Number(catalog.value)],ids.value),'Anforderungen hinzufügen');
    } else {
      const scopes:Record<string,string>={}; for (const e of state.current.entries) if (/\/mappings(?:\/\d+)?\/maps$/.test(e.pointer)) { const mapping=object(valueAt(state.current.value,e.pointer.replace(/\/maps$/,''))); scopes[e.pointer]=`${string(object(mapping['source-resource']).href)} → ${string(object(mapping['target-resource']).href)}`; }
      if (!Object.keys(scopes).length) { form.append(element('p','Dieses Dokument enthält noch keinen Zuordnungsbereich. Erstellen Sie ein Mapping über „Neu“ oder ergänzen Sie den Bereich im JSON.')); return; }
      const scope=select(form,'Katalogpaar',scopes,Object.keys(scopes)[0]), source=field(form,'Quellkennungen',''), target=field(form,'Zielkennungen',''), relationship=select(form,'Beziehung',{'':'Bitte auswählen',...relationships},''), reason=field(form,'Begründung der Zuordnung','','',true);
      finish(form,() => append(state,scope.value,mappingEntry(source.value,target.value,relationship.value,reason.value)),'Zuordnung hinzufügen');
    }
    panel.scrollIntoView({block:'nearest'});
  }
  showRows(); const selected=all.find(r => r.path === tableState.detail); if (selected) showDetail(selected);
}
