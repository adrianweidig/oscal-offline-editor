import { DocumentState, workflowDocument, createDocument, control, uuid, ownProps, previewComponents, applyComponentTransfer } from '../build/core.mjs';

export function conceptFixture() {
  const docs=[];
  const add=(name,value)=>{const doc=new DocumentState(name,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n',undefined,true);docs.push(doc);return doc;};
  const metadata=title=>({title,version:'1.0','oscal-version':'1.2.3','last-modified':'2026-09-06T10:00:00Z',remarks:'Vollständig fiktive Organisation und Testdaten. Keine amtliche Bewertung.'});
  const controls=Array.from({length:5},(_,i)=>({...control('ORG-'+(i+1),['Verantwortung festlegen','Berechtigungen prüfen','Wiederherstellung üben','Netzsegmentierung prüfen','Externe Dienste steuern'][i],'Die Organisation dokumentiert die Umsetzung und hält geeignete Nachweise bereit.'),parts:[{id:'org-'+(i+1)+'_smt',name:'statement',prose:'Die zuständige Person dokumentiert und prüft die Anforderung.'},{id:'org-'+(i+1)+'_obj',name:'assessment-objective',prose:'Feststellen, ob die Umsetzung nachvollziehbar dokumentiert ist.'}]}));
  controls[1].params=[{id:'pruefintervall',label:'Prüfintervall',values:['jährlich']}];
  controls[1].parts[0].prose+=' Wiederholung: {{ insert: param, pruefintervall }}.';
  const catalog=add('01-katalog.json',{catalog:{uuid:uuid(),metadata:metadata('Übungskatalog – fiktive Anforderungen'),groups:[{id:'organisation',title:'Organisation',controls:controls.slice(0,2)},{id:'betrieb',title:'Betrieb',controls:controls.slice(2)}]}});
  const input=(kind,source)=>({kind,source,title:({'profile':'Geltende Anforderungen','system-security-plan':'Sicherheitskonzept – Musterverbund','assessment-plan':'Prüfplan – Musterverbund','assessment-results':'Prüfergebnisse – Musterverbund','plan-of-action-and-milestones':'Maßnahmen – Musterverbund'})[kind],version:'1.0',organization:'Fiktiver Musterverbund',name:'Musterverbund Verwaltung',description:'Fiktiver Informationsverbund mit Verwaltung und IT-Betrieb. Ausschließlich Übungsdaten.'});
  const profile=add('02-profil.json',workflowDocument(input('profile',catalog),docs));
  const template=JSON.parse(createDocument({kind:'component-definition',title:'Umsetzungsvorlage – Administration',version:'1.0',organization:'Fiktiver Musterverbund',name:'Administrationsdienst',description:'Wiederverwendbare Beschreibung der Administration.',type:'service',catalog,selectedIds:''}));
  const component=template['component-definition'].components[0];
  component['control-implementations'][0]['implemented-requirements'].forEach(r=>{r.description='Das Administrations-Team setzt '+r['control-id']+' nach der Betriebsanweisung um.';});
  const definition=add('03-komponenten.json',template);
  const ssp=add('04-sicherheitskonzept.json',workflowDocument(input('system-security-plan',profile),docs));
  applyComponentTransfer(ssp,previewComponents(definition,ssp,docs));
  const system=JSON.parse(ssp.current.text)['system-security-plan'];
  system.metadata.roles=[{id:'isb',title:'Informationssicherheitsbeauftragte'},{id:'betrieb',title:'IT-Betrieb'}];
  const team=uuid();system.metadata.parties=[{uuid:team,type:'organization',name:'Fiktives Betriebsteam'}];
  system.metadata['responsible-parties']=[{'role-id':'betrieb','party-uuids':[team]}];
  system['system-implementation']['inventory-items']=[{uuid:uuid(),description:'Fiktiver Verwaltungsserver',props:[{name:'asset-id',value:'MV-01'}],'implemented-components':[{'component-uuid':component.uuid}]}];
  const evidenceId=uuid();
  system['back-matter']={resources:[{uuid:evidenceId,title:'Betriebsnachweis – Übung',description:'Fiktive Freigabe und Protokoll zur jährlichen Prüfung.',props:[{ns:'urn:oscal-editor:organization:v1',name:'document-version',value:'1.0'}],citation:{text:'DMS / Musterverbund / Prüfung / 2026-09-06'}}]};
  const states=['fulfilled','partial','not-fulfilled','not-assessed','not-applicable'];
  system['control-implementation']['implemented-requirements']=system['control-implementation']['implemented-requirements'].map((r,i)=>({...ownProps(r,{'assessment-status':states[i],'assessment-reason':i===3?'':['Verantwortung durch Freigabe belegt.','Ein System steht zur Prüfung aus.','Wiederherstellung wurde noch nicht geübt.','','Keine externen Dienste im Geltungsbereich.'][i],'responsible-team':i<2?'ISB':'IT-Betrieb'}),...(i===0?{links:[{href:'#'+evidenceId,rel:'evidence'}]}:{})}));
  ssp.applyText(JSON.stringify({'system-security-plan':system},null,2)+'\n');
  const plan=add('05-pruefplan.json',workflowDocument(input('assessment-plan',ssp),docs));
  const results=workflowDocument(input('assessment-results',plan),docs);
  const result=results['assessment-results'].results[0], observation=uuid(), risk=uuid();
  result.observations=[{uuid:observation,title:'Dokumentationsprüfung',description:'Fiktive Sichtung der Freigabe.',methods:['EXAMINE'],collected:'2026-09-06T10:00:00Z','relevant-evidence':[{href:ssp.name+'#'+evidenceId,description:'Freigabevermerk im Übungsnachweis.'}]}];
  result.findings=[{uuid:uuid(),title:'Verantwortung ist belegt',description:'Die formale Freigabe ist dokumentiert.',target:{type:'objective-id','target-id':'org-1_obj',status:{state:'satisfied'}},'related-observations':[{'observation-uuid':observation}]},{uuid:uuid(),title:'Rücksicherung ungeprüft',description:'Ein Wiederherstellungstest fehlt.',target:{type:'statement-id','target-id':'org-3_smt',status:{state:'not-satisfied'}},'related-risks':[{'risk-uuid':risk}]}];
  result.risks=[{uuid:risk,title:'Wiederherstellung nicht nachgewiesen',description:'Rücksicherung wurde nicht getestet.',statement:'Im Störungsfall könnte die Wiederherstellung scheitern.',status:'open',deadline:'2026-12-31T23:59:59Z'}];
  const assessment=add('06-pruefergebnisse.json',results);
  const poam=workflowDocument(input('plan-of-action-and-milestones',ssp),docs), action=poam['plan-of-action-and-milestones'];
  action.risks=[structuredClone(result.risks[0])];
  action.risks[0].links=[{href:assessment.name+'#'+risk,rel:'source'}];
  action.risks[0].remediations=[{uuid:uuid(),lifecycle:'planned',title:'Wiederherstellungstest',description:'Rücksicherung durchführen und Ergebnis dokumentieren.',tasks:[{uuid:uuid(),type:'milestone',title:'Testbericht abnehmen',description:'ISB und IT-Betrieb prüfen den Testbericht.',timing:{'on-date':{date:'2026-12-15T09:00:00Z'}}}]}];
  action['poam-items'][0].title='Wiederherstellung nachweisen';action['poam-items'][0]['related-risks']=[{'risk-uuid':risk}];
  add('07-massnahmen.json',poam);
  add('08-mapping.json',createDocument({kind:'mapping-collection',title:'Übungszuordnung innerhalb des Katalogs',name:'Anforderungsvergleich',description:'Fiktive Zuordnung für Übungszwecke.',version:'1.0',organization:'Fiktiver Musterverbund',source:catalog.name,target:catalog.name,sourceId:'ORG-1',targetId:'ORG-2',relationship:'intersects-with',rationale:'Verantwortung und Berechtigungsprüfung teilen Zuständigkeiten; sie sind nicht gleichwertig.'}));
  return {docs,catalog,profile,definition,ssp,plan,assessment};
}

export function largeConceptFixture() {
  const {docs,catalog,ssp}=conceptFixture(), values=docs.map(d=>structuredClone(d.current.value));
  const base=values[docs.indexOf(catalog)].catalog, system=values[docs.indexOf(ssp)]['system-security-plan'];
  const controls=Array.from({length:995},(_,i)=>({id:'TEST-'+(i+6),title:'Fiktive zusätzliche Anforderung '+(i+6),parts:[{id:'test-'+(i+6)+'_smt',name:'statement',prose:'Langer Übungstext für die Dokumentation von Zuständigkeiten, Umsetzung und Nachweisen. '.repeat(i===0?30:1)}]}));
  base.groups.push(...Array.from({length:20},(_,i)=>({id:'testgruppe-'+i,title:'Übungsgruppe '+(i+1),controls:controls.slice(i*50,(i+1)*50)})));
  const components=Array.from({length:36},(_,i)=>({uuid:uuid(),type:'software',title:'Fiktives System '+(i+1),description:'Zusätzliches System für den Größentest.',status:{state:'operational'}}));
  system['system-implementation'].components.push(...components);
  const states=['fulfilled','partial','not-fulfilled','not-assessed','not-applicable'];
  system['control-implementation']['implemented-requirements'].push(...controls.map((c,i)=>ownProps({uuid:uuid(),'control-id':c.id,'by-components':[{uuid:uuid(),'component-uuid':components[i%36].uuid,description:'Fiktive dokumentierte Umsetzung.'}]},{'assessment-status':states[i%5],'assessment-reason':i%5===3?'':'Fiktive Begründung.','responsible-team':i%2?'ISB':'IT-Betrieb'})));
  return docs.map((d,i)=>new DocumentState(d.name,JSON.stringify(values[i],null,2)+'\n'));
}
