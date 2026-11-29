import { DocumentState, differences, exportName } from '../core/changes/state';
import { searchEntries, tokenText } from '../core/json/document';
import { LIMITS, InputError } from '../core/security/limits';
import { validateDocument, type Issue } from '../core/validation/validate';
import { resolveReferences } from '../core/references/resolve';
import { byId, element, button, clear } from '../ui/components/dom';
import { renderFields } from '../ui/forms/fields';
import { de, labelFor } from '../ui/i18n/de';
import { readFile, readBytes, download, downloadBytes } from './files';
import { rows, object, array, string, update, valueAt, safeName, assessmentCsv, type Creation } from '../core/domain/model';
import { renderTable, newTableState } from '../ui/table';
import { renderWizard } from '../ui/forms/wizard';
import { renderHelp } from '../ui/help';
import { newWorkbenchState, renderWorkbench } from '../ui/workbench';
import { renderWorkflowWizard } from '../ui/forms/workflow-wizard';
import { wb } from '../ui/i18n/de';
import { type ModelName } from '../core/domain/workflow';
import { attachmentFromBytes, createDataPackage, openDataPackage, packageDocuments, type Attachment } from '../core/domain/package';
import { buildConcept, filterRequirements, requirementCsv } from '../core/domain/concept';
import { auditorReport } from '../ui/report';

const workspace: DocumentState[] = [];
let active: DocumentState | undefined;
let pointer = '';
type View = 'form' | 'table' | 'structure' | 'raw' | 'diff' | 'help' | 'wizard' | 'validation' | 'package' | 'workbench' | 'workflow-wizard' | 'report';
let view: View = 'table';
let tableState = newTableState();
let creationCatalog: DocumentState | undefined;
let creationKind: Creation['kind'] | undefined;
let workflowKind:ModelName='system-security-plan';
let workflowSource:DocumentState|undefined;
const attachments:Attachment[]=[];
let attachmentTarget:{doc:DocumentState;path:string}|undefined;
let workbenchState=newWorkbenchState();
let filteredReport=false;
let pendingDraft = false;
let loading = false;
let page = 0;
let issues: Issue[] = [];
let validationText = '';
let validationWorkspace = '';
const revisionIds = new WeakMap<object, number>();
let revisionId = 0;
let previewText = '';
const $ = byId;
const content = $('content');
const search = $<HTMLInputElement>('search');
const filter = $<HTMLSelectElement>('filter');
const fileInput = $<HTMLInputElement>('files');
function say(message: string): void { $('message').textContent = message; }
function report(error: unknown): void {
  const err = error instanceof Error ? error : new Error(String(error));
  say(err.message + (error instanceof InputError ? ` ${error.pointer || ''} · Zeichen ${error.offset}` : ''));
}
function draft(value: boolean): void { pendingDraft = value; renderStatus(); }
function leaveDraft(): boolean { if (pendingDraft && !confirm(de.discard)) return false; pendingDraft = false; return true; }
function navigate(path: string): void {
  if (!leaveDraft()) return;
  pointer = path; view = 'structure'; renderTree(); renderView();
  $('location').focus();
}
function workspaceStamp(): string {
  return workspace.map(d => {
    if (!revisionIds.has(d.current)) revisionIds.set(d.current, ++revisionId);
    return `${revisionIds.get(d.current)}:${[...d.bindings].map(([uri,target]) => uri+'='+workspace.indexOf(target as DocumentState)).join('|')}:${[...d.resourcePaths].join('|')}`;
  }).join(',');
}
function renderStatus(): void {
  $('doc-title').textContent = active ? String(active.current.nodes.get(`/${active.identity.model}/metadata/title`)?.value ?? active.name) : 'Willkommen';
  $('active-file').textContent = active?.name || '';
  $('active-file').hidden = !active;
  $('doc-meta').textContent = active ? `${active.name} · OSCAL ${active.identity.version || 'unbekannt'}` : '';
  $('mode').textContent = active ? active.identity.label : '';
  $('status-mode').textContent = active?.readOnly ? de.readOnly : active ? de.editing : '';
  const dirtyCount = workspace.filter(d => d.dirty).length;
  $('status-workspace').textContent = workspace.length ? `${workspace.length} Dokument${workspace.length === 1 ? '' : 'e'} · ${dirtyCount ? `${dirtyCount} geändert` : de.unchanged.toLocaleLowerCase('de')}` : '';
  $('dirty').textContent = pendingDraft ? 'Nicht übernommene Eingaben' : active?.dirty ? de.unsaved : '';
  $('dirty').className = pendingDraft || active?.dirty ? 'badge warning' : 'badge';
  $<HTMLButtonElement>('edit-mode').disabled = !active || active.forcedReadOnly;
  $('edit-mode').textContent = !active || active.readOnly ? 'Bearbeitung erlauben' : 'Schreibschutz aktivieren';
  $<HTMLButtonElement>('undo').disabled = !active?.canUndo;
  $<HTMLButtonElement>('redo').disabled = !active?.canRedo;
  $<HTMLButtonElement>('validate').disabled = !active;
  $<HTMLButtonElement>('export').disabled = !active || pendingDraft;
  $<HTMLButtonElement>('close').disabled = !active;
  $('workspace-count').textContent = String(workspace.length);
  $<HTMLButtonElement>('package').disabled = !workspace.length || pendingDraft;
  const documentView = !!active && !['help','wizard','workflow-wizard','package','report'].includes(view);
  for (const id of ['document-bar','document-heading','document-actions','view-tabs','validation-summary']) $(id).hidden = !documentView;
  $('structure-nav').hidden = !documentView;
  $('location').hidden = !active || view !== 'structure';
}
function renderWorkspace(): void {
  const host = $('documents'); clear(host);
  for (const doc of workspace) {
    const b = button('', () => {
      if (!leaveDraft()) return;
      active = doc; pointer = `/${doc.identity.model}/metadata`; view = 'workbench'; page = 0; tableState = newTableState();
      workbenchState=newWorkbenchState();workbenchState.context=doc.name;
      issues = []; validationText = ''; previewText = ''; renderAll();
    }, doc === active ? 'document active' : 'document');
    b.setAttribute('aria-pressed', String(doc === active));
    b.title = `${doc.name} · ${doc.identity.label}`;
    b.append(element('span',`${doc.name}${doc.dirty ? ' •' : ''}`,'name'),element('small',wb.modelCodes[doc.identity.model as ModelName]||doc.identity.label));
    host.append(b);
  }
  if (!workspace.length) host.append(element('p','Noch keine Dokumente geöffnet.','subtle'));
}
function renderTree(): void {
  const host = $('tree'); clear(host);
  if (!active || ['help','wizard','workflow-wizard','package','report'].includes(view)) return;
  const allEntries = searchEntries(active.current, search.value, filter.value), summarized=!search.value.trim()&&filter.value==='all';
  const entries = summarized ? allEntries.filter(entry=>entry.depth>0&&entry.depth<=2) : allEntries;
  const maxPage = Math.max(0, Math.ceil(entries.length / LIMITS.results) - 1);
  page = Math.min(page, maxPage);
  $('tree-count').textContent = `${entries.length}${summarized?' von '+allEntries.length:''} Treffer · Seite ${page + 1} / ${maxPage + 1}`;
  for (const e of entries.slice(page * LIMITS.results, (page + 1) * LIMITS.results)) {
    const value = e.node.type === 'number' ? tokenText(active.current, e.pointer) : String(e.node.value);
    const text = e.node.type === 'object' || e.node.type === 'array' ? `${labelFor(e.key)} [${e.node.children?.length ?? 0}]` : `${labelFor(e.key)}: ${value.slice(0, 55)}`;
    const b = button(text, () => navigate(e.pointer), 'tree-node');
    b.title = e.pointer || '/'; b.dataset.depth = String(Math.min(4, e.depth));
    host.append(b);
  }
  $<HTMLButtonElement>('tree-prev').disabled = page <= 0;
  $<HTMLButtonElement>('tree-next').disabled = page >= maxPage;
}
function renderValidation(): void {
  const host = $('issues'); clear(host);
  const stale = !!active && (validationText !== active.current.text || validationWorkspace !== workspaceStamp());
  $('validation-summary').textContent = !active ? 'Noch kein Dokument geöffnet' : stale ? 'Prüfung ausstehend' : `${issues.filter(i => i.severity === 'error').length} Fehler · ${issues.filter(i => i.severity === 'warning').length} Warnungen`;
  const severity = $<HTMLSelectElement>('severity').value;
  const visible = issues.filter(i => severity === 'all' || i.severity === severity);
  for (const item of visible.slice(0, 100)) {
    const b = button('', () => {
      let path = item.pointer;
      while (path && !active?.current.nodes.has(path)) path = path.substring(0, path.lastIndexOf('/'));
      navigate(path);
    }, `issue ${item.severity}`);
    b.append(element('strong', `${item.severity === 'error' ? 'Fehler' : item.severity === 'warning' ? 'Warnung' : 'Hinweis'} · ${item.source}`), element('span', item.message), element('code', item.pointer || '/'));
    host.append(b);
  }
  if (visible.length > 100) host.append(element('p', `${visible.length - 100} weitere Meldungen. Filter verwenden.`));
}
function validate(): void {
  if (!active) return;
  issues = validateDocument(active, workspace);
  validationText = active.current.text; validationWorkspace = workspaceStamp();
  renderValidation();
}
function changed(): void { validationText = ''; previewText = ''; renderAll(); say('Änderungen übernommen.'); }
function capacityCheck(next: string, current?: DocumentState): void {
  const bytes = workspace.filter(d => d !== current).reduce((n,d) => n + new TextEncoder().encode(d.current.text).length,0);
  if (bytes + new TextEncoder().encode(next).length > LIMITS.workspaceBytes) throw new InputError('Änderung überschreitet das Arbeitsbereichslimit von 32 MiB.');
}
function startWizard(catalog?: DocumentState, kind?: Creation['kind']): void {
  if (!leaveDraft()) return;
  if (catalog?.forcedReadOnly) { say('Dieser Katalog kann mit der vorhandenen Modell- oder Zahlenunterstützung nicht als Vorlage angewandt werden.'); return; }
  if (workspace.length >= LIMITS.files) { say('Maximal 64 Dateien. Schließen Sie zuerst ein Dokument.'); return; }
  creationCatalog=catalog; creationKind=kind; view='wizard'; say(''); renderView();
}
function startWorkflow(kind:ModelName='system-security-plan',source?:DocumentState):void {
  if(!leaveDraft())return;
  if(['catalog','component-definition','mapping-collection'].includes(kind)){startWizard(kind==='component-definition'&&source?.identity.model==='catalog'?source:undefined,kind as Creation['kind']);return;}
  workflowKind=kind;workflowSource=source;view='workflow-wizard';renderView();
}
function createdDocument(name:string,text:string):void {
  safeName(name);capacityCheck(text);
  if(workspace.length>=LIMITS.files||workspace.some(d=>d.name.toLowerCase()===name.toLowerCase()))throw new InputError('Dateiname bereits geöffnet oder Dateilimit erreicht.');
  active=new DocumentState(name,text,capacityCheck,true);workspace.push(active);pendingDraft=false;workbenchState=newWorkbenchState();workbenchState.context=active.name;view='workbench';renderAll();validate();say('Dokument erstellt. Exportieren Sie es, um die Datei zu speichern.');
}
function renderReport():void {
  const anchor=workspace.find(d=>d.name===workbenchState.context)||active;if(!anchor)return;
  const concept=buildConcept(anchor,workspace), selection=filteredReport?filterRequirements(concept,workbenchState.filter):concept.requirements;
  content.append(element('h2',wb.report),element('p',filteredReport?wb.filteredReport:wb.wholeReport),element('p',selection.length+' Anforderungen. Der Bericht enthält Umsetzung, Prüfungen, Risiken, Maßnahmen und Nachweisverzeichnis.'),element('p','Für eine PDF-Datei den heruntergeladenen Bericht öffnen und im Druckdialog „Als PDF speichern“ wählen.','subtle'));
  const actions=element('div','','form-actions');
  const run=button(wb.reportDownload,()=>{run.disabled=true;void auditorReport(concept,selection,attachments,filteredReport).then(html=>download(html,'sicherheitskonzept-bericht.html','text/html;charset=utf-8')).catch(report).finally(()=>{run.disabled=false;});},'primary');
  actions.append(run,button(filteredReport?wb.wholeReport:wb.filteredReport,()=>{filteredReport=!filteredReport;renderView();}),button('Bericht und Anlagen als ZIP',()=>{view='package';renderView();}));content.append(actions);
}
function renderView(): void {
  clear(content); renderStatus();
  for (const mode of ['workbench','form','table','structure','raw','diff']) $(`tab-${mode}`).setAttribute('aria-pressed', String(view === mode));
  $('review').hidden = view !== 'validation';
  $('location').textContent = pointer || '/';
  if (view === 'help') { renderHelp(content); return; }
  if(view==='workflow-wizard'){renderWorkflowWizard(content,workspace,workflowKind,workflowSource,createdDocument,()=>{if(leaveDraft()){view='workbench';renderAll();}},draft);return;}
  if(view==='report'){renderReport();return;}
  if (view === 'wizard') {
    renderWizard(content,workspace,creationCatalog,creationKind,(name,text) => {
      safeName(name); capacityCheck(text);
      if (workspace.length >= LIMITS.files || workspace.some(d => d.name.toLowerCase() === name.toLowerCase())) throw new InputError('Dateiname bereits geöffnet oder Dateilimit erreicht.');
      active = new DocumentState(name,text,capacityCheck,true); workspace.push(active); pendingDraft=false; tableState=newTableState(); view='table'; pointer=`/${active.identity.model}/metadata`; renderAll(); validate(); say('Dokument erstellt. Exportieren Sie es, um die Datei zu speichern.');
    },() => { if (leaveDraft()) { view='table'; renderAll(); } },draft); return;
  }
  if (view === 'package') { renderPackage(); return; }
  if (view === 'validation') return;
  if (!active) {
    const welcome = element('div', '', 'welcome');
    welcome.append(element('h2', de.emptyTitle), element('p', de.emptyText,'lead'));
    const actions = element('div','','welcome-actions'); actions.append(button(de.open,() => fileInput.click(),'primary'),button(wb.createConcept,()=>startWorkflow('system-security-plan')),button('Anleitung lesen',() => { view='help'; renderView(); })); welcome.append(actions);
    const cards=element('div','','guide-grid start-grid');
    for (const [kind,title,description] of [['catalog','Katalog','Anforderungen strukturieren und eine gemeinsame Grundlage schaffen.'],['component-definition','Komponenten','Den IST-Zustand beschreiben, Anforderungen bewerten und Nachweise zuordnen.'],['mapping-collection','Mapping','Anforderungen verschiedener Kataloge vergleichen und begründet verbinden.']] as const) {
      const card=element('section','','guide-card'); card.append(element('h3',title),element('p',description),button('Geführt erstellen',() => startWizard(undefined,kind))); cards.append(card);
    }
    welcome.append(cards,element('p','Vorhandene JSON-Dateien oder Datenpakete können Sie auch in das Fenster ziehen.','drop-hint'));
    content.append(welcome); return;
  }
  const state = active;
  if (state.forcedReadOnly) content.append(element('p', 'Modell, Version oder Zahlenbereich ist nicht vollständig unterstützt. Sichere Anzeige und unveränderter Export sind verfügbar.', 'notice'));
  if(view==='workbench') {renderWorkbench(content,state,workspace,workbenchState,{changed,report,draft,leave:leaveDraft,focus:doc=>{active=doc;renderStatus();renderWorkspace();},create:startWorkflow,created:createdDocument,reportDownload:filtered=>{filteredReport=filtered;view='report';renderView();},attach:(doc,path)=>{attachmentTarget={doc,path};$<HTMLInputElement>('attachment-file').click();},downloadAttachment:attachment=>downloadBytes(attachment.bytes,attachment.name),attachments});}
  else if (view === 'table') { renderTable(content,state,workspace,tableState,{changed,report,draft,leave:leaveDraft,navigate,apply:() => startWizard(state)}); }
  else if (view === 'form' || view === 'structure') {
    if (view === 'form') {
      pointer=`/${state.identity.model}/metadata`; const data=rows(state), stats=element('div','','stats');
      const numbers = state.identity.model === 'catalog' ? [[data.length,'Anforderungen'],[state.current.entries.filter(e => /\/groups\/\d+$/.test(e.pointer)).length,'Gruppen'],[array(object(object(state.current.value.catalog)['back-matter']).resources).length,'Quellen / Nachweise']] : state.identity.model === 'component-definition' ? [[data.filter(r => r.kind === 'component').length,'Komponenten'],[data.filter(r => r.kind === 'requirement').length,'Anforderungen'],[data.filter(r => r.kind === 'requirement' && r.status !== 'not-assessed').length,'Bewertet']] : [[data.length,'Zuordnungen'],[state.identity.version,'OSCAL-Version'],[state.readOnly ? 'Lesen' : 'Bearbeiten','Modus']];
      for (const [value,label] of numbers) { const stat=element('div','','stat'); stat.append(element('strong',String(value)),element('span',String(label))); stats.append(stat); } content.append(stats);
      if (state.identity.model === 'catalog') content.append(button('Katalog anwenden',() => startWizard(state),'primary'));
    }
    content.append(element('h2', pointer.endsWith('/metadata') ? 'Dokumentinformationen' : labelFor(pointer.split('/').pop() || 'Dokument')));
    renderFields(content, state, state.current.nodes.has(pointer) ? pointer : '', navigate, changed, report, draft);
    const refs = resolveReferences(state, workspace).filter(r => r.pointer.startsWith(pointer + '/') || r.pointer === pointer).slice(0, 25);
    if (refs.length) {
      content.append(element('h3', 'Verweise in diesem Bereich'));
      for (const r of refs) {
        const row = element('p', `${r.value} · ${r.status}`, 'reference');
        if (r.status === 'resolved') row.append(button('Zum Ziel', () => {
          if (!leaveDraft()) return;
          const target = workspace.find(d => d === r.targetDocument);
          if (target) { active = target; pointer = r.targetPointer ?? ''; renderAll(); }
        }));
        content.append(row);
      }
    }
  } else if (view === 'raw') {
    const label = element('label', 'Vollständiges JSON · Übernahme erst nach Prüfung');
    const raw = element('textarea', '', 'raw'); raw.id = 'raw-json'; label.htmlFor = raw.id;
    raw.value = state.current.text; raw.spellcheck = false; raw.readOnly = state.readOnly;
    raw.addEventListener('input', () => draft(raw.value !== state.current.text));
    const apply = button('JSON prüfen und übernehmen', () => {
      try { state.applyText(raw.value); draft(false); validationText = ''; previewText = ''; renderAll(); say('JSON übernommen.'); } catch (error) { report(error); }
    }, 'primary');
    apply.disabled = state.readOnly;
    content.append(label, raw, apply);
  } else if (view === 'diff') {
    content.append(element('h2', 'Änderungen vor dem Export'), element('p', 'Vergleich mit der geöffneten Originaldatei. Arrays bleiben in ihrer Reihenfolge; die gewählte Behandlung der Revisionsmetadaten wird darunter angezeigt.', 'subtle'));
    const diff = differences(state.original, state.current);
    if (!diff.length) content.append(element('p',state.isNew ? 'Neu erstelltes Dokument. Der erste Export legt die JSON-Datei ab.' : 'Keine Änderung. Der ursprüngliche JSON-Text bleibt exakt erhalten.','subtle'));
    for (const item of diff.slice(0, 200)) {
      const block = element('section', '', 'difference');
      block.append(element('code', item.pointer || '/'), element('h3', 'Original'), element('pre', item.before.slice(0, 3000)), element('h3', 'Arbeitskopie'), element('pre', item.after.slice(0, 3000)));
      content.append(block);
    }
    if (diff.length > 200) content.append(element('p', `${diff.length} Änderungen insgesamt. Die Vorschau zeigt 200; prüfen Sie weitere Änderungen im JSON.`, 'notice'));
    previewText = state.current.text;
    let exportDocument=state;
    if(state.changed||state.isNew) {
      const label=element('label','','choice'), metadata=element('input');metadata.type='checkbox';
      metadata.checked=true;
      label.append(metadata,element('span','Als neue OSCAL-Dokumentrevision exportieren · Dokument-UUID und Änderungszeit für diesen Export aktualisieren'));
      const revision=element('p','','subtle'),changes=element('div');content.append(label,revision,changes);
      const refresh=()=>{
        const prepared=packageDocuments([state],false,metadata.checked);exportDocument=prepared.documents[0];clear(changes);
        for(const change of prepared.changes)for(const edit of change.edits)changes.append(element('p',edit.path+' → '+String(edit.value),'subtle'));
        revision.textContent=metadata.checked?'Neue Revision: Die heruntergeladene Datei erhält eine neue Dokument-UUID und die aktuelle Änderungszeit.':'Entwurf: Inhaltliche Änderungen werden mit unveränderter Dokument-UUID und Änderungszeit exportiert. Dieser Download ist keine neue OSCAL-Dokumentrevision.';
        revision.className=metadata.checked?'subtle':'notice';
      };
      metadata.addEventListener('change',refresh);refresh();
    }
    const warnings = issues.filter(i => i.severity !== 'info');
    let approval: HTMLInputElement | undefined;
    if (warnings.length) {
      const label = element('label', de.exportWarning, 'export-approval');
      approval = element('input'); approval.type = 'checkbox'; approval.id = 'export-confirm'; label.prepend(approval);
      content.append(label);
    }
    content.append(button('Als neue JSON-Datei herunterladen', () => {
      try {
        if (pendingDraft || previewText !== state.current.text || validationText !== state.current.text || validationWorkspace !== workspaceStamp()) throw new Error('Bitte aktuelle Änderungen zuerst prüfen und die Exportvorschau erneut öffnen.');
        if (warnings.length && !approval?.checked) throw new Error('Bitte den Export trotz Fehlern oder Warnungen bewusst bestätigen.');
        download(exportDocument.exportText(), state.isNew ? state.name : exportName(state.name)); state.markExported(); renderStatus(); renderWorkspace(); say('Download übergeben. Prüfen Sie die Datei im Downloadordner.');
      } catch (error) { report(error); }
    }, 'primary'));
    if (state.identity.model === 'component-definition' && rows(state).some(r => r.kind === 'requirement')) {
      content.append(element('h3','Bewertungsbericht'),element('p','CSV enthält alle dokumentierten Anforderungen dieses Komponentendokuments mit Geltungsbereich, Soll-/IST-Zustand, Status, Begründung, Zuständigkeit und Nachweisen. Tabellenfilter begrenzen diesen vollständigen Bericht nicht. Zum Weiterbearbeiten das OSCAL-JSON aufbewahren.','subtle'),button('Bewertungsbericht als CSV',() => {
        if (warnings.length && !approval?.checked) { say('Bitte den Export trotz Fehlern oder Warnungen bewusst bestätigen.'); return; }
        download(assessmentCsv(state,workspace),state.name.replace(/\.json$/i,'') + '-bewertung.csv','text/csv;charset=utf-8');
      }));
    }
  }
}
function renderPackage(): void {
  content.append(element('h2','Dateipaket für die Übergabe'),element('p','Das Datenpaket enthält ausgewählte OSCAL-Dokumente und kann im Editor wieder geöffnet werden. Bericht und Anlagen können Sie gemeinsam weitergeben.'));
  const picks=workspace.map(doc=>{const label=element('label','','choice'),input=element('input');input.type='checkbox';input.checked=true;label.append(input,element('span',doc.name));content.append(label);return {doc,input};});
  const settings=element('div','','package-options');
  const option=(label:string,checked:boolean):HTMLInputElement=>{const group=element('label','','choice'),input=element('input');input.type='checkbox';input.checked=checked;group.append(input,element('span',label));settings.append(group);return input;};
  const includeReport=option('Auditorenbericht und CSV-Auswertung beifügen',workspace.some(d=>d.identity.model==='system-security-plan'));
  const rewrite=option('Zugeordnete Quellen auf die Dateinamen im Paket anpassen',false);
  const metadata=option('Geänderte Dateien als neue OSCAL-Dokumentrevisionen exportieren · Dokument-UUID und Änderungszeit aktualisieren',true);
  const attachmentPicks=attachments.map(attachment=>({attachment,input:option('Anlage: '+attachment.name,true)}));
  content.append(settings);
  const preview=element('div'),summary=element('p','','notice'),revision=element('p','','subtle'),consentLabel=element('label',de.exportWarning,'export-approval'),consent=element('input');consent.type='checkbox';consentLabel.prepend(consent);content.append(summary,revision,preview,consentLabel);
  const stamp=workspaceStamp();let prepared=packageDocuments([]), messages:Issue[]=[];
  const refresh=():void=>{
    clear(preview);consent.checked=false;
    const selected=picks.filter(p=>p.input.checked).map(p=>p.doc);
    prepared=packageDocuments(selected,rewrite.checked,metadata.checked);
    const draftCount=metadata.checked?0:selected.filter(doc=>doc.changed||doc.isNew||prepared.changes.some(change=>change.name===doc.name)).length;
    revision.textContent=draftCount?`Entwurfspaket: ${draftCount} geänderte Dokument${draftCount===1?'':'e'} behalten ihre bisherige Dokument-UUID und Änderungszeit. Das Paket enthält dafür keine neuen OSCAL-Dokumentrevisionen.`:'Neue Revision: Geänderte Dokumente erhalten eine neue Dokument-UUID und die aktuelle Änderungszeit.';
    revision.className=draftCount?'notice':'subtle';
    const selectedPaths=new Set(attachmentPicks.filter(p=>p.input.checked).map(p=>p.attachment.path));
    for(const doc of prepared.documents)for(const path of [...doc.resourcePaths])if(!selectedPaths.has(path))doc.resourcePaths.delete(path);
    messages=prepared.documents.flatMap(doc=>validateDocument(doc,prepared.documents));
    summary.textContent=selected.length+' Dokumente · '+messages.filter(i=>i.severity==='error').length+' Fehler · '+messages.filter(i=>i.severity==='warning').length+' Warnungen';
    consentLabel.hidden=!messages.some(i=>i.severity!=='info');
    for(const source of selected) {
      const doc=prepared.documents.find(d=>d.name===source.name)!;
      const details=element('details'),changes=differences(source.original,doc.current);
      details.append(element('summary',doc.name+' · '+changes.length+' Änderungen'));
      for(const change of changes.slice(0,100))details.append(element('code',change.pointer),element('pre',change.before.slice(0,2000)+'\n→\n'+change.after.slice(0,2000)));
      for(const issue of validateDocument(doc,prepared.documents).slice(0,30))details.append(element('p',issue.message+' · '+issue.pointer,'subtle'));
      preview.append(details);
    }
    for(const change of prepared.changes)for(const edit of change.edits)preview.append(element('p',change.name+' · '+edit.path+' → '+String(edit.value),'notice'));
  };
  for(const input of [...picks.map(p=>p.input),rewrite,metadata,...attachmentPicks.map(p=>p.input)])input.addEventListener('change',()=>{try{refresh();}catch(e){report(e);}});
  refresh();
  const run=button('ZIP herunterladen',()=>{
    void (async()=>{
      if(pendingDraft||workspaceStamp()!==stamp)throw new Error('Dateistand geändert. Öffnen Sie die Paketvorschau erneut.');
      if(messages.some(i=>i.severity!=='info')&&!consent.checked)throw new Error('Bitte den Export trotz Fehlern oder Warnungen bewusst bestätigen.');
      run.disabled=true;
      const selected=picks.filter(p=>p.input.checked).map(p=>p.doc), chosenAttachments=attachmentPicks.filter(p=>p.input.checked).map(p=>p.attachment), extras:Record<string,string>={};
      for(const doc of prepared.documents)if(rows(doc).some(r=>r.kind==='requirement'))extras[doc.name.replace(/\.json$/i,'')+'-bewertung.csv']=assessmentCsv(doc,prepared.documents);
      if(includeReport.checked) {
        const root=prepared.documents.find(d=>d.name===workbenchState.context)||prepared.documents.find(d=>d.identity.model==='system-security-plan')||prepared.documents[0];
        if(root){const concept=buildConcept(root,prepared.documents);extras['sicherheitskonzept-bericht.html']=await auditorReport(concept,concept.requirements,chosenAttachments);extras['sicherheitskonzept-bewertung.csv']=requirementCsv(concept);}
      }
      const data=await createDataPackage(prepared.documents,chosenAttachments,extras);
      downloadBytes(data,'oscal-dokumente.zip','application/zip');selected.forEach(d=>d.markExported());renderStatus();renderWorkspace();say('Datenpaket an den Download übergeben.');
    })().catch(report).finally(()=>{run.disabled=false;});
  },'primary');content.append(run);
}
function renderAll(): void { renderWorkspace(); renderTree(); renderView(); renderValidation(); }
async function importFiles(files: File[]): Promise<void> {
  if (loading || !leaveDraft()) return;
  loading = true;
  try {
    const staged: DocumentState[] = [];
    const stagedAttachments:Attachment[]=[];
    const names=new Set(workspace.map(d=>d.name.toLocaleLowerCase('en')));
    let bytes=workspace.reduce((n,d)=>n+new TextEncoder().encode(d.current.text).length,0);
    const stage=(name:string,text:string):void=>{
      safeName(name);const key=name.toLocaleLowerCase('en');
      if(names.has(key))throw new InputError('Diese Datei ist bereits geöffnet: '+name+'. Schließen Sie sie vor einem erneuten Import.');
      names.add(key);bytes+=new TextEncoder().encode(text).length;
      if(workspace.length+staged.length>=LIMITS.files)throw new InputError('Maximal 64 JSON-Dateien pro Arbeitsbereich.');
      if(bytes>LIMITS.workspaceBytes)throw new InputError('Arbeitsbereich überschreitet 32 MiB.');
      staged.push(new DocumentState(name,text,capacityCheck));
    };
    for(const file of files) {
      if(/\.zip$/i.test(file.name)) {
        if(file.size>112*1024*1024)throw new InputError('ZIP-Datei überschreitet das Paketlimit.');
        const data=await openDataPackage(await readBytes(file));
        for(const doc of data.documents)stage(doc.name,doc.text);
        for(const attachment of data.attachments) {
          const existing=[...attachments,...stagedAttachments].find(a=>a.path.toLowerCase()===attachment.path.toLowerCase());
          if(existing&&existing.sha256!==attachment.sha256)throw new InputError('Mehrdeutiger Anlagenpfad: '+attachment.path);
          if(!existing)stagedAttachments.push(attachment);
        }
      }else stage(file.name,await readFile(file));
    }
    if(attachments.length+stagedAttachments.length>LIMITS.attachments||[...attachments,...stagedAttachments].reduce((n,a)=>n+a.bytes.length,0)>LIMITS.attachmentsBytes)throw new InputError('Anlagen überschreiten 128 Dateien oder 64 MiB.');
    workspace.push(...staged);attachments.push(...stagedAttachments);
    for(const doc of workspace)for(const attachment of attachments)doc.resourcePaths.add(attachment.path);
    active = staged.find(d=>d.identity.model==='system-security-plan')??staged[0]??active;
    pointer = active?.identity.model ? `/${active.identity.model}/metadata` : '';
    view = 'workbench'; workbenchState=newWorkbenchState();workbenchState.context=active?.name||'';tableState=newTableState(); page = 0; validationText = ''; previewText = ''; issues = [];
    renderAll(); if (active) validate();
    say(`${staged.length} Datei(en) geöffnet. Originale bleiben unverändert.`);
  } catch (error) { report(error); }
  finally { loading = false; fileInput.value = ''; }
}
fileInput.addEventListener('change', () => { void importFiles(Array.from(fileInput.files ?? [])); });
$<HTMLInputElement>('attachment-file').addEventListener('change',()=>{
  const input=$<HTMLInputElement>('attachment-file'),file=input.files?.[0],target=attachmentTarget;
  if(!file||!target)return;
  const revision=target.doc.current;
  void (async()=>{
    if(file.size>LIMITS.attachmentBytes)throw new InputError('Eine Anlage darf höchstens 16 MiB groß sein.');
    const attachment=await attachmentFromBytes(file.name,await readBytes(file),file.type||'application/octet-stream',attachments);
    if(target.doc.current!==revision||!workspace.includes(target.doc))throw new InputError('Der Nachweis wurde inzwischen geändert. Bitte die Anlage erneut auswählen.');
    const resource=object(valueAt(target.doc.current.value,target.path));
    const rlinks=array(resource.rlinks);
    if(rlinks.some(r=>string(object(r).href)===encodeURI(attachment.path)))throw new InputError('Diese Anlage ist bereits diesem Nachweis zugeordnet.');
    update(target.doc,[{path:target.path+'/rlinks',value:[...rlinks,{href:encodeURI(attachment.path),'media-type':attachment.mediaType,hashes:[{algorithm:'SHA-256',value:attachment.sha256}]}]}],'Anlage zugeordnet');
    if(!attachments.some(a=>a.path===attachment.path))attachments.push(attachment);
    for(const doc of workspace)doc.resourcePaths.add(attachment.path);
    changed();say('Anlage dem Nachweis zugeordnet. Sie wird mit dem Datenpaket exportiert.');
  })().catch(report).finally(()=>{input.value='';attachmentTarget=undefined;});
});
$('open').addEventListener('click', () => fileInput.click());
$('new').addEventListener('click',() => startWizard());
$('help').addEventListener('click',() => { if (leaveDraft()) { view='help'; say(''); renderView(); } });
$('package').addEventListener('click',() => { if (leaveDraft()) { view='package'; say(''); renderView(); } });
$('theme').addEventListener('change',() => { document.documentElement.dataset.theme=$<HTMLSelectElement>('theme').value; });
window.addEventListener('pageshow',() => { $<HTMLSelectElement>('theme').value=document.documentElement.dataset.theme || 'system'; });
$('edit-mode').addEventListener('click', () => { if (active && leaveDraft()) { active.setReadOnly(!active.readOnly); renderAll(); } });
$('undo').addEventListener('click', () => { try { if (active && leaveDraft()) { active.undo(); validationText = ''; renderAll(); } } catch (error) { report(error); } });
$('redo').addEventListener('click', () => { try { if (active && leaveDraft()) { active.redo(); validationText = ''; renderAll(); } } catch (error) { report(error); } });
$('validate').addEventListener('click', () => { if (pendingDraft) say('Eingaben zuerst übernehmen oder verwerfen.'); else { validate(); view='validation'; renderView(); } });
$('export').addEventListener('click', () => { if (active && leaveDraft()) { validate(); view = 'diff'; renderView(); $('content').focus(); } });
$('close').addEventListener('click', () => {
  if (!active || !leaveDraft() || (active.dirty && !confirm(de.close))) return;
  workspace.splice(workspace.indexOf(active), 1); active = workspace[0]; pointer = ''; issues = []; validationText = ''; view='table'; tableState=newTableState(); renderAll();
});
for (const mode of ['workbench','form','table','structure','raw','diff'] as const) $(`tab-${mode}`).addEventListener('click', () => {
  if (!leaveDraft()) return;
  view = mode; if (mode === 'diff') validate(); renderTree(); renderView();
});
let timer: ReturnType<typeof setTimeout>;
search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { page = 0; renderTree(); }, 180); });
filter.addEventListener('change', () => { page = 0; renderTree(); });
$('severity').addEventListener('change', renderValidation);
$('tree-prev').addEventListener('click', () => { page--; renderTree(); });
$('tree-next').addEventListener('click', () => { page++; renderTree(); });
$('root').addEventListener('click', () => navigate(''));
document.addEventListener('dragover', event => { event.preventDefault(); });
document.addEventListener('drop', event => { event.preventDefault(); if (event.dataTransfer?.files.length) void importFiles(Array.from(event.dataTransfer.files)); });
window.addEventListener('beforeunload', event => { if (pendingDraft || workspace.some(d => d.dirty)) { event.preventDefault(); event.returnValue = ''; } });
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!pendingDraft) $('export').click(); }
});
renderAll();
