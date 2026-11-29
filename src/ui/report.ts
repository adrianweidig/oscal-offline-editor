import { type Concept, type Requirement, fulfillment } from '../core/domain/concept';
import { array, object, string, statuses, NS } from '../core/domain/model';
import { type Attachment, sha256 } from '../core/domain/package';
import { element } from './components/dom';
import { renderBars, renderGraph } from './visuals';
import { wb, labelFor } from './i18n/de';

export const reportStyle=String.raw`
:root{--ink:#18212c;--muted:#48576a;--line:#c5cdd6;--surface:#fff;--surface-alt:#f3f5f8;--accent:#31597f}*{box-sizing:border-box}body{font:15px/1.55 ui-sans-serif,"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:var(--ink);max-width:1120px;margin:32px auto;padding:0 28px}h1{font-size:30px;line-height:1.2}h2{font-size:23px;border-bottom:2px solid var(--line);margin-top:36px;padding-bottom:8px}h3{font-size:18px;margin:22px 0 8px}h4{font-size:15px;margin-bottom:7px}p{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#2a4f72}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid var(--line);padding:8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:var(--surface-alt)}dl{display:grid;grid-template-columns:180px minmax(0,1fr);gap:5px 16px}dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}.subtle,.chart-summary{color:var(--muted)}.notice{padding:12px;border-left:4px solid #a56300;background:#fff3d6}.requirement{border-top:1px solid var(--line);margin-top:24px;padding-top:8px}.requirement-text{background:var(--surface-alt);padding:12px;white-space:pre-wrap}.status{font-weight:700}.statline{font-size:20px}.visual-scroll,.graph-viewport{overflow:auto}.chart-figure,.graph-figure{margin:24px 0}figcaption{font-size:17px;font-weight:600}.chart-grid{stroke:#d6dce3}.chart-axis,.chart-detail{fill:#48576a;font-size:12px}.chart-group,.chart-total{fill:#18212c;font-size:14px}.chart-number{fill:#18212c;font-size:13px;font-weight:700}.chart-fill-fulfilled{fill:#85cba7}.chart-fill-partial{fill:#f3ca76}.chart-fill-not-fulfilled{fill:#eea4ab}.chart-fill-not-assessed{fill:#ccd4df}.chart-fill-not-applicable{fill:#e3e6ea}.chart-hatch{stroke:#283648;stroke-opacity:.25;fill:none;stroke-width:1}.chart-segment{stroke:#fff;stroke-width:1}.chart-legend{display:flex;flex-wrap:wrap;gap:4px 12px;color:#48576a;font-size:11px}.chart-legend-item{display:inline-flex;align-items:center;gap:5px}.chart-legend-swatch{display:inline-block;width:9px;height:9px;background:#ccd4df}.chart-legend-fulfilled{background:#85cba7}.chart-legend-partial{background:#f3ca76}.chart-legend-not-fulfilled{background:#eea4ab}.chart-legend-not-assessed{background:#ccd4df}.chart-legend-not-applicable{background:#e3e6ea}.graph-node{fill:#e9eef4;stroke:#31597f;stroke-width:1.2}.graph-node-evidence,.graph-node-observation{fill:#e7f5ec;stroke:#196645}.graph-node-risk,.graph-node-finding{fill:#fff3d6;stroke:#9d5900}.graph-node-action,.graph-node-task{fill:#e8edf2;stroke:#526075}.graph-node-label{fill:#18212c;font-size:13px}.graph-lane-title{fill:#48576a;font-size:12px;font-weight:600}.graph-edge{stroke:#63738b;stroke-width:1.2;fill:none}.graph-edge-mapping{stroke-dasharray:5 4}.graph-arrow{fill:#63738b}.graph-edge-label{fill:#48576a;font-size:9px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}svg{max-width:100%;height:auto}summary{font-weight:600;cursor:pointer;margin:12px 0}.report-details{border-left:2px solid var(--line);padding-left:12px;margin:10px 0}.source-hash{font-family:monospace;font-size:10px;overflow-wrap:anywhere}
@page{size:A4 portrait;margin:16mm 14mm}@media print{body{max-width:none;margin:0;padding:0;font-size:10pt}h1{font-size:22pt}h2{font-size:16pt}h3{font-size:12pt}nav,.print-help{display:none}.requirement{break-inside:auto}h1,h2,h3,h4,dt,figcaption{break-after:avoid}p{orphans:3;widows:3}table{font-size:8pt}tr{break-inside:avoid}thead{display:table-header-group}figure{break-inside:auto}.graph-viewport{break-inside:avoid}.visual-scroll,.graph-viewport{overflow:visible}svg{width:100%;height:auto}.chart-figure{break-inside:auto}.graph-figure svg{max-height:160mm}.chart-data{display:block}.chart-data table{display:table}.relationship-table{break-before:auto}.notice{border:1px solid #9d5900}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
`;
function details(host:HTMLElement,value:unknown,depth=0):void {
  if(depth>5)return;
  const data=object(value);
  for(const [key,v]of Object.entries(data)) {
    if(['uuid','title','description','metadata'].includes(key))continue;
    if(key==='props'&&Array.isArray(v)) {
      const list=element('dl'), labels:Record<string,string>={'assessment-status':'Bewertung der Komponente','assessment-reason':'Begründung','responsible-team':'Verantwortlich',evidence:'Nachweise','document-version':'Dokumentstand'};
      for(const prop of v.map(object)){const own=prop.ns===NS,name=string(prop.name),value=string(prop.value);list.append(element('dt',own?(labels[name]||name):name),element('dd',own&&name==='assessment-status'?(statuses[value]||value):value));}host.append(list);
    }else if(typeof v==='string'||typeof v==='number'||typeof v==='boolean'){const list=element('dl');list.append(element('dt',labelFor(key)),element('dd',wb.nativeValues[String(v)]||String(v)));host.append(list);}
    else if(Array.isArray(v)) {
      const block=element('div','','report-details');block.append(element('h4',labelFor(key)));
      for(const item of v)if(item&&typeof item==='object'){const i=object(item);if(i.title)block.append(element('p',string(i.title)));if(i.description)block.append(element('p',string(i.description)));details(block,item,depth+1);}else block.append(element('p',String(item)));
      host.append(block);
    }else if(v&&typeof v==='object'){const block=element('div','','report-details');block.append(element('h4',labelFor(key)));const nested=object(v);if(nested.title)block.append(element('p',string(nested.title)));if(nested.description)block.append(element('p',string(nested.description)));details(block,v,depth+1);host.append(block);}
  }
}
export async function auditorReport(concept:Concept,requirements:Requirement[]=concept.requirements,attachments:Attachment[]=[],filtered=false):Promise<string> {
  const report=document.implementation.createHTMLDocument('Sicherheitskonzept – Bericht');
  report.documentElement.lang='de';
  const metadata=object(object((concept.ssp||concept.active).current.value[concept.ssp?'system-security-plan':Object.keys(wb.models).find(k=>concept.active.current.value[k])||'']).metadata);
  const title=string(metadata.title)||(concept.ssp||concept.active).name;
  report.title=title+' – Bericht';
  const charset=report.createElement('meta');charset.setAttribute('charset','utf-8');report.head.prepend(charset);
  const style=report.createElement('style');style.textContent=reportStyle;report.head.append(style);
  const styleDigest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(reportStyle));
  const styleHash=btoa(String.fromCharCode(...new Uint8Array(styleDigest)));
  const csp=report.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; style-src 'sha256-"+styleHash+"'; script-src 'none'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";report.head.prepend(csp);
  const body=report.body;body.append(element('h1',title),element('p',filtered?wb.filteredReport:wb.wholeReport,'status'),element('p','Erstellt am '+new Date().toLocaleString('de-DE')+' · Dokumentversion '+string(metadata.version),'subtle'),element('p','PDF speichern: im Browser Drucken öffnen und „Als PDF speichern“ auswählen.','print-help'));
  const nav=element('nav');for(const [id,title]of [['overview','Überblick'],['requirements','Anforderungen'],['implementation','Umsetzung und Inventar'],['assessment','Prüfungen'],['risks','Risiken und Maßnahmen'],['evidence','Nachweise'],['sources','Dokumentstände']]){const a=element('a',title);a.href='#'+id;nav.append(a,document.createTextNode(' · '));}body.append(nav);
  if(filtered)body.append(element('p','Der Auszug enthält '+requirements.length+' von '+concept.requirements.length+' Anforderungen. Geltungsbereich, Inventar, Prüfungen, Maßnahmen und Nachweisverzeichnis werden zur Einordnung vollständig mitgegeben.','notice'));
  const heading=(id:string,title:string):HTMLElement=>{const section=element('section');section.id=id;section.append(element('h2',title));body.append(section);return section;};
  const overview=heading('overview',wb.sections.overview), system=object(object(concept.ssp?.current.value['system-security-plan'])['system-characteristics']);
  overview.append(element('p',string(system.description)));
  const counts=fulfillment(requirements);overview.append(element('p',counts.total+' Anforderungen · '+counts.fulfilled+' vollständig erfüllt · '+counts.applicable+' anwendbar','statline'));
  if(!concept.baselineComplete)overview.append(element('p',wb.baselineMissing,'notice'));
  for(const problem of concept.problems)overview.append(element('p',problem,'notice'));
  if(Object.keys(system).length)details(overview,system);
  const groups=[...new Set(requirements.map(r=>r.groupId))];
  for(let offset=0;offset<Math.max(1,groups.length);offset+=8) {
    const included=new Set(groups.slice(offset,offset+8));
    if(groups.length>8)overview.append(element('h3','Anforderungsgruppen '+(offset+1)+'–'+Math.min(offset+8,groups.length)+' von '+groups.length));
    renderBars(overview,concept,requirements.filter(r=>included.has(r.groupId)));
  }
  renderGraph(overview,concept,requirements,{depth:2,type:'',selected:'',zoom:1,print:true});
  for(const details of overview.querySelectorAll('details'))details.open=true;
  const req=heading('requirements',wb.sections.requirements);
  for(const r of requirements) {
    const section=element('section','','requirement');section.append(element('h3',r.id+' · '+r.title),element('p',r.catalog.name+' · '+r.group,'subtle'),element('p',r.description,'requirement-text'),element('p',concept.ssp?'Gesamtbewertung: '+statuses[r.status]:'Keine systemweite Gesamtbewertung','status'));
    const values=element('dl');for(const [label,text]of [[wb.reason,r.reason],[wb.labels.owner,r.owner],[wb.evidence,r.evidence],[wb.remarks,string(r.assessment?.value.remarks)]])if(text)values.append(element('dt',label),element('dd',text));section.append(values);
    if(array(r.value.params).length)details(section,{params:r.value.params});
    if(r.assessment?.value['set-parameters'])details(section,{'set-parameters':r.assessment.value['set-parameters']});
    const objectives=array(r.value.parts).map(object).filter(p=>p.name==='assessment-objective'||p.name==='objective');
    if(objectives.length)details(section,{parts:objectives});
    if(!r.implementations.length)section.append(element('p',wb.noImplementation,'subtle'));
    for(const impl of r.implementations){section.append(element('h4',impl.title),element('p',impl.description));details(section,impl.value);}
    const keys=new Set([r.key,...r.implementations.map(i=>i.key)]);
    const related=concept.relations.filter(e=>keys.has(e.from)||keys.has(e.to));
    for(const link of related){const other=concept.entities.find(e=>e.key===(keys.has(link.from)?link.to:link.from));if(other)section.append(element('p',link.label+': '+other.title+' · '+other.doc.name,'subtle'));}
    req.append(section);
  }
  for(const [id,title,kinds]of [['implementation','Umsetzung, Inventar und Zuständigkeiten',['component','capability','inventory','party','role']],['assessment',wb.sections.assessments,['plan','result','observation','finding']],['risks',wb.sections.risks,['risk','action','task']]] as const) {
    const section=heading(id,title);
    for(const entity of concept.entities.filter(e=>(kinds as readonly string[]).includes(e.kind))) {
      const part=element('section','','requirement');part.append(element('h3',entity.title),element('p',wb.kinds[entity.kind]+' · '+entity.doc.name,'subtle'),element('p',entity.description));
      const selected={...object(entity.value)};if(entity.kind==='plan'){details(part,{'reviewed-controls':selected['reviewed-controls'],tasks:selected.tasks});}
      else if(entity.kind==='result'){details(part,{start:selected.start,end:selected.end,'reviewed-controls':selected['reviewed-controls']});}
      else {delete selected.remediations;delete selected.tasks;details(part,selected);}section.append(part);
    }
  }
  const evidence=heading('evidence',wb.sections.evidence);
  for(const entity of concept.entities.filter(e=>e.kind==='evidence')) {
    evidence.append(element('h3',entity.title),element('p',entity.description),element('p',entity.doc.name+' · '+entity.id,'subtle'));details(evidence,entity.value);
    for(const link of array(entity.value.rlinks).map(object)) {
      const attachment=attachments.find(a=>a.path===link.href||encodeURI(a.path)===link.href);
      if(attachment){const anchor=element('a',attachment.name);anchor.href=encodeURI(attachment.path);anchor.download=attachment.name;evidence.append(anchor,element('p','SHA-256: '+attachment.sha256,'source-hash'));}
    }
  }
  const sources=heading('sources','Dokumentstände und Herkunft');
  for(const doc of concept.documents) {
    const hash=await sha256(new TextEncoder().encode(doc.current.text));sources.append(element('h3',doc.name),element('p','SHA-256: '+hash,'source-hash'));
    const root=object(doc.current.value[Object.keys(wb.models).find(k=>doc.current.value[k])||'']), metadata=object(root.metadata);
    sources.append(element('p',string(metadata.title)));details(sources,metadata);sources.append(element('p','Dokument-UUID: '+string(root.uuid),'source-hash'));
  }
  return '<!doctype html>\n'+new XMLSerializer().serializeToString(report.documentElement);
}
