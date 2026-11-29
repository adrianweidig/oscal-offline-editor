import { DocumentState } from '../../core/changes/state';
import { createDocument, safeName, rows, relationships, required, type Creation } from '../../core/domain/model';
import { validateSchema, validateDocument } from '../../core/validation/validate';
import { parseDocument } from '../../core/json/document';
import { button, clear, element } from '../components/dom';
import { choices, field, select } from './inputs';
import { helpLink } from '../help';
export function renderWizard(host: HTMLElement, workspace: DocumentState[], initialCatalog: DocumentState | undefined, initialKind: Creation['kind'] | undefined, done: (name:string,text:string) => void, cancel: () => void, draft: (v:boolean) => void): void {
  let step = initialCatalog || initialKind ? 1 : 0;
  let filename = initialCatalog || initialKind === 'component-definition' ? 'komponenten.json' : initialKind === 'mapping-collection' ? 'mapping.json' : 'katalog.json';
  const input: Creation = { kind: initialCatalog ? 'component-definition' : initialKind || 'catalog', title: '', version:'1.0', organization:'', name:'', description:'', group:'', controlId:'', type:'service', catalog:initialCatalog, selectedIds:'', source:'',target:'',sourceId:'',targetId:'',relationship:'',rationale:'' };
  const types = { catalog:'Katalog erstellen', 'component-definition':'Komponenten dokumentieren', 'mapping-collection':'Mapping erstellen' };
  let candidate = '';
  draft(false);
  function render(): void {
    clear(host); const heading = element('h2',initialCatalog ? 'Katalog anwenden' : 'Neues Dokument'); heading.tabIndex = -1;
    const progress = element('ol','','wizard-steps');
    ['Dokumenttyp','Angaben','Inhalte','Prüfen'].forEach((name,i) => { const li = element('li',`${i+1}. ${name}`,i === step ? 'current' : ''); if (i === step) li.setAttribute('aria-current','step'); progress.append(li); });
    host.append(heading,progress);
    const form = element('form','','wizard-form'); form.noValidate = true;
    const error = element('p','','form-error'); error.setAttribute('role','alert'); error.tabIndex = -1;
    form.append(error); let capture = () => {};
    if (step === 0) {
      choices(form,'Was möchten Sie erstellen?',types,input.kind,value => { input.kind = value as Creation['kind']; filename = value === 'catalog' ? 'katalog.json' : value === 'component-definition' ? 'komponenten.json' : 'mapping.json'; });
      form.append(element('p','Ein Katalog definiert Anforderungen. Komponenten beschreiben deren Umsetzung. Ein Mapping stellt Beziehungen zwischen zwei Katalogen her.'),helpLink('layers'));
    } else if (step === 1) {
      form.append(element('h3',types[input.kind]),element('p','Diese Angaben identifizieren das Dokument. Die Dokumentversion vergeben Sie selbst; die Dateihistorie verwalten Sie in Ihrem DMS oder Git.'));
      const title = field(form,'Dokumenttitel',input.title), organization = field(form,'Organisation (optional)',input.organization), version = field(form,'Dokumentversion',input.version), name = field(form,'Dateiname',filename,'JSON-Dateiname ohne Ordner. Zugehörige Dokumente verweisen auf diesen Namen.');
      capture = () => { input.title = title.value; input.organization = organization.value; input.version = version.value; filename = name.value; };
    } else if (step === 2) {
      if (input.kind === 'catalog') {
        form.append(element('h3','Mit einer Anforderung beginnen'),element('p','Eine Gruppe bündelt verwandte Anforderungen. Die Kennung verbindet später eine Anforderung mit ihrer Umsetzung. Weitere Anforderungen können Sie anschließend in der Tabelle ergänzen.'));
        const group = field(form,'Gruppe (optional)',input.group), id = field(form,'Anforderungskennung',input.controlId,'Eindeutig und ohne Leerzeichen, beispielsweise SEC-01.'), name = field(form,'Anforderungstitel',input.name), desc = field(form,'Anforderungstext',input.description,'Beschreiben Sie konkret, was im Geltungsbereich erreicht werden muss.',true);
        form.append(helpLink('catalog')); capture = () => { input.group=group.value; input.controlId=id.value; input.name=name.value; input.description=desc.value; };
      } else if (input.kind === 'component-definition') {
        form.append(element('h3','Geltungsbereich und Anforderungen'),element('p','Benennen Sie den Dienst, das System oder den Prozess, für den Sie die Umsetzung dokumentieren. Ausgewählte Anforderungen beginnen mit „Nicht bewertet“.'));
        const name = field(form,'Komponentenname',input.name), type = select(form,'Komponententyp',{service:'Dienst',software:'Software',hardware:'Hardware','process-procedure':'Prozess / Verfahren',policy:'Richtlinie',system:'System (eigener Typ)'},input.type), desc = field(form,'Geltungsbereich und Beschreibung',input.description,'Beschreiben Sie Aufgaben, Grenzen und betroffene Bereiche.',true);
        const catalogs = workspace.filter(d => d.identity.model === 'catalog' && !d.forcedReadOnly), options: Record<string,string> = { '':'Ohne Katalog beginnen' };
        catalogs.forEach((c,i) => options[String(i)] = c.name);
        const catalog = select(form,'Anforderungen aus Katalog',options,input.catalog ? String(catalogs.indexOf(input.catalog)) : '');
        const ids = field(form,'Anforderungskennungen (optional)',input.selectedIds,'Leer = alle Anforderungen. Für eine Auswahl Kennungen mit Komma oder Leerzeichen trennen.');
        const counts = element('p','','notice'); const refresh = () => { const c = catalogs[Number(catalog.value)]; counts.textContent = catalog.value !== '' && c ? `${rows(c).length} Anforderungen verfügbar: ${rows(c).slice(0,12).map(r => r.id).join(', ')}${rows(c).length > 12 ? ', …' : ''}` : 'Ohne Katalog entsteht zunächst eine Komponentenbeschreibung.'; }; catalog.addEventListener('change',refresh); refresh(); form.append(counts,helpLink('component'));
        capture = () => { input.name=name.value; input.type=type.value; input.description=desc.value; input.catalog=catalog.value === '' ? undefined : catalogs[Number(catalog.value)]; input.selectedIds=ids.value; };
      } else {
        form.append(element('h3','Eine begründete Zuordnung'),element('p','Lesen Sie beide Anforderungen im fachlichen Zusammenhang. Die Beziehung wird aus Sicht der Quelle angegeben. Hier wird inhaltlich (semantisch) verglichen.'));
        const desc = field(form,'Zweck des Mappings',input.description,'Beschreiben Sie, wofür die Zuordnung verwendet werden soll.',true);
        const catalogNames = workspace.filter(d => d.identity.model === 'catalog').map(d => d.name);
        const hint = catalogNames.length ? `Geöffnet: ${catalogNames.join(', ')}` : 'Dateiname eines Katalogs oder dessen veröffentlichte URI. Ein Verweis lädt keine Datei nach.';
        const source = field(form,'Quellkatalog',input.source,hint), target = field(form,'Zielkatalog',input.target,hint), sourceId = field(form,'Quellkennungen',input.sourceId,'Eine oder mehrere Kennungen, durch Komma getrennt.'), targetId = field(form,'Zielkennungen',input.targetId), relationship = select(form,'Beziehung',{'':'Bitte auswählen',...relationships},input.relationship), reason = field(form,'Begründung der Zuordnung',input.rationale,'Erklären Sie Gemeinsamkeiten, Unterschiede und verbleibende Lücken.',true);
        form.append(helpLink('mapping')); capture = () => { input.description=desc.value; input.source=source.value; input.target=target.value; input.sourceId=sourceId.value; input.targetId=targetId.value; input.relationship=relationship.value; input.rationale=reason.value; };
      }
    } else {
      form.append(element('h3','Angaben prüfen'),element('p','Das Dokument wird erst mit „Dokument erstellen“ in den Arbeitsbereich übernommen. Speichern Sie es danach über „Exportieren“.'));
      const summary = element('dl','','summary-list');
      const preview = new DocumentState(filename,candidate);
      for (const [name,value] of Object.entries({Dokumenttyp:types[input.kind],Titel:input.title,Dateiname:filename,Organisation:input.organization || 'Nicht angegeben',Dokumentversion:input.version,'OSCAL-Version':'1.2.3',Einträge:String(rows(preview).length),Katalog:input.catalog?.name || input.source || 'Kein Quellverweis',Prüfung:'Schema gültig'})) { summary.append(element('dt',name),element('dd',value)); }
      form.append(summary,element('p','Neue Identifikatoren und Erstellungszeit werden einmalig erzeugt. Eine Prüfung der fachlichen Inhalte bleibt erforderlich.','field-hint'));
      for (const issue of validateDocument(preview,[...workspace,preview]).filter(i => i.severity !== 'info').slice(0,20)) form.append(element('p',`${issue.severity === 'error' ? 'Fehler' : 'Hinweis'}: ${issue.message} (${issue.pointer})`,'notice'));
    }
    const actions = element('div','','form-actions');
    if (step > 0) actions.append(button('Zurück',() => { capture(); step--; render(); }));
    const next = element('button',step === 3 ? 'Dokument erstellen' : 'Weiter','primary'); next.type = 'submit'; actions.append(next,button('Abbrechen',cancel)); form.append(actions);
    form.addEventListener('input',() => draft(true));
    form.addEventListener('submit',event => { event.preventDefault(); try {
      capture();
      if (step === 1) { required(input.title,'Dokumenttitel'); required(input.version,'Dokumentversion'); safeName(filename); if (workspace.some(d => d.name.toLowerCase() === filename.toLowerCase())) throw new Error('Dieser Dateiname ist bereits geöffnet. Wählen Sie einen eindeutigen Namen.'); }
      if (step === 2) { candidate = createDocument(input); const problems = validateSchema(parseDocument(candidate)); if (problems.some(p => p.severity === 'error')) throw new Error(`Angaben entsprechen noch nicht dem OSCAL-Schema: ${problems[0].pointer} – ${problems[0].message}`); }
      if (step === 3) { done(filename,candidate); return; }
      step++; render();
    } catch (e) { error.textContent = e instanceof Error ? e.message : String(e); error.focus(); } });
    host.append(form); heading.focus();
  }
  render();
}
