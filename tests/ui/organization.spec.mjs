import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {unzipSync,strFromU8} from 'fflate';
import {DocumentState,validateSchema,rows,createDocument} from '../../build/core.mjs';
const entry=pathToFileURL(path.resolve('dist/index.html')).href;
const fixture=path.resolve('tests/fixtures/catalog.json');
async function next(page){await page.getByRole('button',{name:'Weiter',exact:true}).click();}
async function details(page,title,name){await page.getByLabel('Dokumenttitel',{exact:true}).fill(title);await page.getByLabel('Organisation (optional)',{exact:true}).fill('IT-Verbund Nord');await page.getByLabel('Dateiname',{exact:true}).fill(name);await next(page);}
async function exportJson(page){await page.locator('#export').click();if(await page.locator('#export-confirm').count())await page.locator('#export-confirm').check();const [d]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Als neue JSON-Datei herunterladen'}).click()]);return {name:d.suggestedFilename(),text:await fs.readFile(await d.path(),'utf8')};}
test('guided creation of all three models, retained answers and valid JSON export',async({page,context})=>{
  const requests=[];context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});await context.setOffline(true);await page.goto(entry);
  for(const [kind,title,name] of [['catalog','Betriebskatalog','betrieb.json'],['component-definition','Sicherheitskonzept','konzept.json'],['mapping-collection','Vergleich','vergleich.json']]){
    await page.locator('#new').click();await page.getByRole('radio',{name:kind==='catalog'?'Katalog erstellen':kind==='component-definition'?'Komponenten dokumentieren':'Mapping erstellen',exact:true}).check();await next(page);
    await details(page,title,name);
    if(kind==='catalog'){await page.getByLabel('Gruppe (optional)',{exact:true}).fill('Betrieb');await page.getByLabel('Anforderungskennung',{exact:true}).fill('SEC-01');await page.getByLabel('Anforderungstitel',{exact:true}).fill('Freigabe dokumentieren');await page.getByLabel('Anforderungstext',{exact:true}).fill('Alle Änderungen müssen freigegeben sein.');}
    if(kind==='component-definition'){await page.getByLabel('Komponentenname',{exact:true}).fill('Rechenzentrum');await page.getByLabel('Geltungsbereich und Beschreibung',{exact:true}).fill('Systeme im Rechenzentrum Nord.');}
    if(kind==='mapping-collection'){await page.getByLabel('Zweck des Mappings',{exact:true}).fill('Abgleich von Freigabeanforderungen.');await page.getByLabel('Quellkatalog',{exact:true}).fill('betrieb.json');await page.getByLabel('Zielkatalog',{exact:true}).fill('ziel.json');await page.getByLabel('Quellkennungen',{exact:true}).fill('SEC-01');await page.getByLabel('Zielkennungen',{exact:true}).fill('Z-01');await page.getByLabel('Beziehung',{exact:true}).selectOption('equivalent-to');await page.getByLabel('Begründung der Zuordnung',{exact:true}).fill('Beide Anforderungen verlangen eine Freigabe.');}
    await next(page);await expect(page.getByRole('heading',{name:'Angaben prüfen'})).toBeVisible();
    await page.getByRole('button',{name:'Zurück',exact:true}).click();
    if(kind==='catalog')await expect(page.getByLabel('Anforderungstitel',{exact:true})).toHaveValue('Freigabe dokumentieren');
    await next(page);await page.getByRole('button',{name:'Dokument erstellen',exact:true}).click();await expect(page.locator('#dirty')).toHaveText('Ungespeicherte Änderungen');
    const result=await exportJson(page);expect(result.name).toBe(name);expect(validateSchema(new DocumentState(name,result.text).current)).toEqual([]);expect(JSON.parse(result.text)[kind].metadata.title).toBe(title);
  }
  expect(requests).toEqual([]);
});
test('ISB/Admin workflow: apply catalog, assess, filter, undo, CSV and linked ZIP round-trip',async({page,context,browserName})=>{
  const requests=[],errors=[];context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});page.on('pageerror',e=>errors.push(e.message));await context.setOffline(true);await page.goto(entry);await page.locator('#files').setInputFiles(fixture);await page.locator('#tab-table').click();
  await page.getByRole('button',{name:'Katalog anwenden',exact:true}).click();await details(page,'Informationssicherheitskonzept Nord','konzept.json');
  await page.getByLabel('Komponentenname',{exact:true}).fill('Rechenzentrum Nord');await page.getByLabel('Geltungsbereich und Beschreibung',{exact:true}).fill('Betrieb der Fachverfahren im Rechenzentrum Nord.');
  await next(page);await page.getByRole('button',{name:'Dokument erstellen',exact:true}).click();
  const fixtureDoc=JSON.parse(await fs.readFile(fixture,'utf8')), controlId=rows(new DocumentState('catalog.json',JSON.stringify(fixtureDoc)))[0].id;
  await page.getByRole('button',{name:`${controlId} öffnen`,exact:true}).click();
  await page.getByRole('radio',{name:'Teilweise erfüllt',exact:true}).check();await page.getByLabel('Umsetzung',{exact:true}).fill('Freigaben sind für zwei Systeme eingerichtet.');
  await page.getByRole('button',{name:'Änderungen übernehmen',exact:true}).click();await expect(page.locator('.form-error')).toContainText('Begründung');
  await page.getByLabel('Begründung',{exact:true}).fill('Das dritte System wird im nächsten Wartungsfenster umgestellt.');await page.getByLabel('Verantwortliches Team / Person',{exact:true}).fill('Admin-Team Nord');await page.getByLabel('Nachweise',{exact:true}).fill('DMS-4711 / Betriebsfreigabe, Abschnitt 3');await page.getByLabel('Bemerkungen',{exact:true}).fill('ISB prüft die Restlücke.');await page.getByRole('button',{name:'Änderungen übernehmen',exact:true}).click();
  await expect(page.getByRole('radio',{name:'Teilweise erfüllt',exact:true})).toBeChecked();await page.locator('#undo').click();await expect(page.getByRole('radio',{name:'Nicht bewertet',exact:true})).toBeChecked();await page.locator('#redo').click();
  await page.getByLabel('Status filtern',{exact:true}).selectOption('fulfilled');await expect(page.getByText('Keine passenden Einträge.',{exact:false})).toBeVisible();await page.getByLabel('Status filtern',{exact:true}).selectOption('partial');
  await page.locator('#table-search').fill('Admin-Team Nord');await expect(page.locator('tbody tr')).toHaveCount(1);
  for(const theme of ['light','dark']){await page.locator('#theme').selectOption(theme);expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);await fs.mkdir('output/playwright',{recursive:true});await page.screenshot({path:`output/playwright/${browserName}-organization-${theme}.png`,fullPage:true});}
  const result=await exportJson(page);const exported=new DocumentState(result.name,result.text);expect(rows(exported).find(r=>r.kind==='requirement'&&r.id===controlId).status).toBe('partial');expect(validateSchema(exported.current)).toEqual([]);
  const [csv]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Bewertungsbericht als CSV',exact:true}).click()]);const csvText=await fs.readFile(await csv.path(),'utf8');for(const text of ['Teilweise erfüllt','Admin-Team Nord','DMS-4711','IT-Verbund Nord','Betrieb der Fachverfahren'])expect(csvText).toContain(text);
  await page.locator('#package').click();await expect(page.getByLabel('Geänderte Dateien als neue OSCAL-Dokumentrevisionen exportieren',{exact:false})).toBeChecked();if(await page.locator('.export-approval').isVisible())await page.locator('.export-approval input').check();
  const [zip]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'ZIP herunterladen',exact:true}).click()]);const files=unzipSync(await fs.readFile(await zip.path()));
  expect(Object.keys(files).sort()).toEqual(['catalog.json','konzept-bewertung.csv','konzept.json','oscal-paket.json']);expect(strFromU8(files['catalog.json'])).toBe(await fs.readFile(fixture,'utf8'));
  const packaged=JSON.parse(strFromU8(files['konzept.json']))['component-definition'],single=JSON.parse(result.text)['component-definition'];expect(packaged.uuid).not.toBe(single.uuid);expect(packaged.metadata['last-modified']).not.toBe(single.metadata['last-modified']);packaged.uuid=single.uuid;packaged.metadata['last-modified']=single.metadata['last-modified'];expect(packaged).toEqual(single);
  await page.locator('#files').setInputFiles({name:'konzept-reimport.json',mimeType:'application/json',buffer:Buffer.from(result.text)});await page.locator('#tab-table').click();await expect(page.locator('tbody .status-partial')).toHaveText('Teilweise erfüllt');
  expect(requests).toEqual([]);expect(errors).toEqual([]);
});
test('table search, sorting, pagination and narrow viewport retain direct actions',async({page,browserName})=>{
  const text=await fs.readFile(fixture,'utf8'), doc=JSON.parse(text);doc.catalog.controls=Array.from({length:123},(_,i)=>({id:`R-${i+1}`,title:`Anforderung ${i+1}`,parts:[{name:'statement',prose:'Nachweis dokumentieren.'}]}));delete doc.catalog.groups;
  await page.goto(entry);await page.locator('#files').setInputFiles({name:'viele.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});await page.locator('#tab-table').click();
  await expect(page.locator('tbody tr')).toHaveCount(50);await page.getByRole('button',{name:'Nächste Seite',exact:true}).click();await expect(page.getByText('Seite 2 von 3',{exact:true})).toBeVisible();
  await page.locator('#table-search').fill('Anforderung 123');await expect(page.locator('tbody tr')).toHaveCount(1);await expect(page.locator('tbody')).toContainText('R-123');
  await page.getByRole('button',{name:'Filter zurücksetzen',exact:true}).click();await page.getByRole('columnheader',{name:'ID',exact:false}).getByRole('button').click();await expect(page.locator('tbody tr').first()).toContainText('R-123');
  for(const width of [1024,640]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`output/playwright/${browserName}-table-${width}.png`,fullPage:true});}
});
test('embedded guidance and curated links require deliberate navigation; themes do not persist',async({page,context})=>{
  const requests=[];context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});await context.route(/^https?:/,route=>route.fulfill({status:200,body:'Public reference'}));await page.goto(entry);await page.locator('#help').click();
  await expect(page.getByRole('heading',{name:'Mit OSCAL arbeiten',exact:true})).toBeVisible();await expect(page.getByText('DMS', {exact:false}).first()).toBeVisible();expect(requests).toEqual([]);
  const link=page.getByRole('link',{name:'Katalogmodell: Feldreferenz (NIST) (neuer Tab, Internet erforderlich)',exact:true});await expect(link).toHaveAttribute('rel','noopener noreferrer');
  const [popup]=await Promise.all([context.waitForEvent('page'),link.click()]);await popup.waitForLoadState();expect(await popup.evaluate(()=>window.opener)).toBeNull();expect(await popup.evaluate(()=>document.referrer)).toBe('');expect(requests.length).toBeGreaterThan(0);await popup.close();
  await page.locator('#theme').selectOption('dark');await page.reload();await expect(page.locator('#theme')).toHaveValue('system');expect(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}))).toEqual({local:0,session:0});
});
test('direct structural forms preserve existing content and reject duplicate IDs',async({page})=>{
  await page.goto(entry);await page.locator('#files').setInputFiles(fixture);await page.locator('#tab-table').click();await page.locator('#edit-mode').click();
  await page.getByRole('button',{name:'Anforderung hinzufügen',exact:true}).click();
  await page.getByLabel('Zielgruppe',{exact:true}).selectOption('new');await page.getByLabel('Gruppenkennung',{exact:true}).fill('netz');await page.getByLabel('Gruppentitel',{exact:true}).fill('Netzbetrieb');
  await page.getByLabel('Anforderungskennung',{exact:true}).fill('NET-01');await page.getByLabel('Anforderungstitel',{exact:true}).fill('Zugriff begrenzen');await page.getByLabel('Anforderungstext',{exact:true}).fill('Netzzugriffe werden freigegeben.');
  await page.locator('.detail-form').getByRole('button',{name:'Anforderung hinzufügen',exact:true}).click();await expect(page.locator('tbody')).toContainText('NET-01');
  await page.getByRole('button',{name:'Zugriff begrenzen öffnen',exact:true}).click();await page.getByLabel('Anforderungstitel',{exact:true}).fill('Netzzugriff begrenzen');await page.getByRole('button',{name:'Änderungen übernehmen',exact:true}).click();
  const result=await exportJson(page), parsed=JSON.parse(result.text), original=JSON.parse(await fs.readFile(fixture,'utf8'));expect(parsed.catalog.groups[0]).toEqual(original.catalog.groups[0]);expect(parsed.catalog.groups[1].controls[0].title).toBe('Netzzugriff begrenzen');expect(validateSchema(new DocumentState(result.name,result.text).current)).toEqual([]);
  await page.locator('#tab-table').click();await page.getByRole('button',{name:'Netzzugriff begrenzen öffnen',exact:true}).click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Eintrag entfernen',exact:true}).click();await expect(page.locator('tbody')).not.toContainText('NET-01');await page.locator('#undo').click();await expect(page.locator('tbody')).toContainText('NET-01');
  await page.getByRole('button',{name:'Anforderung hinzufügen',exact:true}).click();await page.getByLabel('Anforderungskennung',{exact:true}).fill('NET-01');await page.getByLabel('Anforderungstitel',{exact:true}).fill('Duplikat');await page.getByLabel('Anforderungstext',{exact:true}).fill('Soll abgewiesen werden.');await page.locator('.detail-form').getByRole('button',{name:'Anforderung hinzufügen',exact:true}).click();await expect(page.locator('.form-error')).toContainText('existiert bereits');
});
test('imported mapping and component documents support direct editing and addition',async({page})=>{
  const input={title:'Testdokument',version:'1.0',organization:'Betrieb',name:'Dienst',description:'Dokumentierter Bereich.',group:'',controlId:'A',type:'service',selectedIds:'',source:'a.json',target:'b.json',sourceId:'A-01',targetId:'B-01',relationship:'equivalent-to',rationale:'Gleichwertiger Inhalt.'};
  await page.goto(entry);await page.locator('#files').setInputFiles({name:'mapping.json',mimeType:'application/json',buffer:Buffer.from(createDocument({...input,kind:'mapping-collection'}))});await page.locator('#tab-table').click();await page.locator('#edit-mode').click();
  await page.getByRole('button',{name:'A-01 → B-01 öffnen',exact:true}).click();await page.getByLabel('Beziehung',{exact:true}).selectOption('subset-of');await page.getByLabel('Begründung der Zuordnung',{exact:true}).fill('Das Ziel umfasst zusätzlich eine Wirksamkeitsprüfung.');await page.getByRole('button',{name:'Änderungen übernehmen',exact:true}).click();
  await page.getByRole('button',{name:'Zuordnung hinzufügen',exact:true}).click();await page.getByLabel('Quellkennungen',{exact:true}).fill('A-02');await page.getByLabel('Zielkennungen',{exact:true}).fill('B-02');await page.getByLabel('Beziehung',{exact:true}).selectOption('intersects-with');await page.getByLabel('Begründung der Zuordnung',{exact:true}).fill('Eine Anforderung überschneidet sich.');await page.locator('.detail-form').getByRole('button',{name:'Zuordnung hinzufügen',exact:true}).click();
  let result=await exportJson(page);expect(rows(new DocumentState(result.name,result.text)).map(r=>r.status)).toEqual(['subset-of','intersects-with']);
  await page.locator('#files').setInputFiles({name:'components.json',mimeType:'application/json',buffer:Buffer.from(createDocument({...input,kind:'component-definition'}))});await page.locator('#tab-table').click();await page.locator('#edit-mode').click();await page.getByRole('button',{name:'Dienst öffnen',exact:true}).click();await page.getByLabel('Geltungsbereich und Beschreibung',{exact:true}).fill('Erweiterter Geltungsbereich.');await page.getByRole('button',{name:'Änderungen übernehmen',exact:true}).click();
  await page.getByRole('button',{name:'Komponente hinzufügen',exact:true}).click();await page.getByLabel('Komponentenname',{exact:true}).fill('Freigabeprozess');await page.getByLabel('Komponententyp',{exact:true}).selectOption('process-procedure');await page.getByLabel('Geltungsbereich und Beschreibung',{exact:true}).fill('Organisatorische Freigaben.');await page.locator('.detail-form').getByRole('button',{name:'Komponente hinzufügen',exact:true}).click();
  result=await exportJson(page);const state=new DocumentState(result.name,result.text);expect(rows(state).filter(r=>r.kind==='component')).toHaveLength(2);expect(validateSchema(state.current)).toEqual([]);
});
