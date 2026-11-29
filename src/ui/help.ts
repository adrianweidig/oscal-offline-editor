import { element } from './components/dom';
export const sources = {
  layers: ['OSCAL: Modelle und Zusammenspiel (NIST)','https://pages.nist.gov/OSCAL/learn/concepts/layer/'],
  catalog: ['Katalogmodell: Feldreferenz (NIST)','https://pages.nist.gov/OSCAL-Reference/models/v1.2.3/catalog/json-reference/'],
  component: ['Komponentenmodell: Feldreferenz (NIST)','https://pages.nist.gov/OSCAL-Reference/models/v1.2.3/component-definition/json-reference/'],
  profile: ['Profile auswählen, zusammenführen und anpassen (NIST)','https://pages.nist.gov/OSCAL/learn/concepts/processing/profile-resolution/'],
  ssp: ['Sicherheitskonzept und konkrete Umsetzung (NIST)','https://pages.nist.gov/OSCAL/learn/concepts/layer/implementation/ssp/'],
  ap: ['Prüfplanung (NIST)','https://pages.nist.gov/OSCAL/learn/concepts/layer/assessment/assessment-plan/'],
  ar: ['Prüfergebnisse und Befunde (NIST)','https://pages.nist.gov/OSCAL/learn/concepts/layer/assessment/assessment-results/'],
  poam: ['Risiken und Maßnahmen (NIST)','https://pages.nist.gov/OSCAL/learn/concepts/layer/assessment/poam/'],
  mapping: ['Mappingmodell: Beziehungen und Felder (NIST)','https://pages.nist.gov/OSCAL-Reference/models/v1.2.3/mapping/json-reference/'],
  bsi: ['Stand-der-Technik-Bibliothek (BSI)','https://github.com/BSI-Bund/Stand-der-Technik-Bibliothek'],
} as const;
export function helpLink(key: keyof typeof sources): HTMLAnchorElement {
  const [title,url] = sources[key], a = element('a',`${title} ↗`); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer'; a.setAttribute('aria-label',`${title} (neuer Tab, Internet erforderlich)`); return a;
}
export function renderHelp(host: HTMLElement): void {
  host.append(element('p','HANDBUCH','eyebrow'),element('h2','Mit OSCAL arbeiten'),element('p','Wählen Sie das Dokument passend zu Ihrer Aufgabe. Anforderungen, Umsetzung und Zuordnung haben unterschiedliche Rollen.','lead'));
  const cards = element('div','','guide-grid');
  for (const [title,description,key] of [
    ['Katalog · Was wird gefordert?','Ein Katalog bündelt Anforderungen. Gruppen gliedern sie thematisch; jede Anforderung hat eine Kennung, einen Titel und einen fachlichen Text. Behalten Sie veröffentlichte Kennungen bei, damit Umsetzungen darauf verweisen können.','catalog'],
    ['Profil · Was gilt für uns?','Ein Profil wählt Anforderungen aus einem oder mehreren Katalogen aus, gliedert sie und passt Parameter an. Die aufgelöste Grundlage zeigt den geltenden Anforderungssatz. Quellen müssen zuvor geöffnet und eindeutig zugeordnet sein.','profile'],
    ['Komponenten · Was lässt sich wiederverwenden?','Eine Komponente kann eine Software, ein Dienst oder ein organisatorischer Prozess sein. Ihre Definition beschreibt wiederverwendbare Umsetzungen. Übernehmen Sie ausgewählte Vorlagen nach Vorschau in das Sicherheitskonzept.','component'],
    ['Sicherheitskonzept · Wie ist unser IST-Zustand?','Das SSP beschreibt den konkreten Informationsverbund, Systemgrenzen, Komponenten, Inventar und Verantwortlichkeiten. Hier dokumentieren ISB und Admins Umsetzung und Gesamtbewertungen zu den geltenden Anforderungen.','ssp'],
    ['Prüfplan · Was und wie wird geprüft?','Prüfumfang, Prüfziele, Methoden, Tätigkeiten, Zuständigkeiten und Termine werden vor der Prüfung dokumentiert. Der Prüfplan verweist auf das Sicherheitskonzept.','ap'],
    ['Prüfergebnisse · Was wurde festgestellt?','Beobachtungen und Nachweise begründen Befunde zu konkreten Statements oder Prüfzielen. Ein Prüfergebnis ist eine eigene Bewertung und verändert die manuelle Gesamtbewertung nicht.','ar'],
    ['Maßnahmen · Wie behandeln wir Risiken?','Ein Maßnahmenplan dokumentiert Risiken, Behandlungen, Fristen und Meilensteine. Aus einem Risiko kann direkt eine Maßnahme für einen ausgewählten Plan angelegt werden.','poam'],
    ['Mapping · Wie hängen Kataloge zusammen?','Ein Mapping ordnet Anforderungen eines Quellkatalogs denen eines Zielkatalogs zu. Entscheiden Sie anhand der Inhalte über Gleichwertigkeit, Teilmengen oder Überschneidungen. Eine Zuordnung allein belegt keine Umsetzung.','mapping'],
  ] as const) { const card = element('section','','guide-card'); card.append(element('h3',title),element('p',description),helpLink(key)); cards.append(card); }
  host.append(cards);
  const guide = (title: string, steps: string[]) => { const section = element('section','','help-section'), list = element('ol','','steps'); section.append(element('h3',title)); for (const step of steps) list.append(element('li',step)); section.append(list); host.append(section); };
  guide('Ein Sicherheitskonzept anlegen und pflegen',[
    'Öffnen Sie die zusammengehörigen JSON-Dateien oder ein zuvor exportiertes Datenpaket. Im Überblick erscheinen Anforderungen, Umsetzungsquote und fehlende Quellen.',
    'Wählen Sie „Sicherheitskonzept erstellen“. Der Assistent führt durch Organisation, Geltungsbereich und Anforderungsgrundlage. Profile werden mit ihren Quellen aufgelöst.',
    'Unter „Umsetzung“ beschreiben Sie Systeme und Inventar. Komponentenvorlagen lassen sich nach Vorschau übernehmen. Die systemweite Gesamtbewertung wird dabei nicht aus einer Vorlage abgeleitet.',
    'Unter „Anforderungen“ genügt ein Klick auf eine Tabellenzeile oder einen Graphknoten. Gesamtstatus, Begründung, Zuständigkeit, Umsetzung und Nachweise werden im rechten Formular gepflegt. Auf schmalen Fenstern kehrt „Schließen“ zur erhaltenen Auswahl zurück.',
    '„Prüfungen“ verbindet Prüfplan, Beobachtungen und Befunde. „Risiken & Maßnahmen“ dokumentiert die Behandlung festgestellter Risiken. Nachweise werden als Ressourcen mit Fundstelle und Dokumentstand erfasst; Dateien können ausdrücklich beigefügt werden.',
    'Prüfen Sie das Dokument. Ein grünes Schemaergebnis prüft die Datenstruktur; die sachliche Wirksamkeit der Maßnahmen muss Ihre Organisation beurteilen.',
    '„Bericht erstellen“ erzeugt einen eigenständig öffnungsfähigen HTML-Bericht. Zum PDF im Browser Drucken und „Als PDF speichern“ wählen. Ein gefilterter Auszug muss ausdrücklich ausgewählt werden.',
    '„Dateipaket exportieren“ bündelt JSON, CSV, Bericht und ausgewählte Anlagen. Prüfen Sie angebotene Dateiverweisänderungen und Metadaten vor dem Download.',
  ]);
  guide('Dokumente weiterpflegen und übergeben',[
    'Legen Sie die exportierten Dateien in Ihrem DMS, Git-Repository oder freigegebenen Ordner ab. Versionshistorie, Berechtigungen und Freigaben werden dort verwaltet.',
    'Öffnen Sie zum Weiterarbeiten das Datenpaket oder die zusammengehörigen JSON-Dateien. Die Gesamtbewertung steht am Anforderungseintrag des SSP; Komponentenbewertungen und Prüfbefunde bleiben eigenständig.',
    '„Dokumentversion“ ist ein normales OSCAL-Metadatenfeld. Der Editor führt keine Versionshistorie und ändert Datum, UUID oder Version bestehender Dokumente nicht automatisch. Rückgängig gilt nur während der Sitzung.',
    'Stimmen Sie vor der Übergabe das verlangte OSCAL-Modell, die Version und organisationsspezifische Eigenschaften mit dem Empfänger ab. Ein BSI- oder anderes Empfängerprofil ist nicht automatisch bestätigt.',
  ]);
  host.append(element('h3','Bewertungen verstehen'),element('p','„Erfüllt“ bedeutet, dass die beschriebene Anforderung im angegebenen Geltungsbereich umgesetzt ist. „Teilweise erfüllt“ erfordert die Beschreibung der verbleibenden Lücke. „Nicht erfüllt“ dokumentiert die fehlende Umsetzung. „Nicht anwendbar“ braucht eine fachliche Begründung. Alle Angaben sind Selbstauskünfte der bearbeitenden Organisation.'));
  host.append(element('p','Status, Begründung, verantwortliches Team und Nachweisangaben werden als benannte OSCAL-Eigenschaften im Namensraum urn:oscal-editor:organization:v1 gespeichert. Umsetzung und Bemerkungen nutzen die regulären OSCAL-Felder. Die Quellenreferenz verbindet die Bewertung mit der Anforderungskennung.'));
  host.append(element('h3','Weiterlesen'),element('p','Diese Anleitung ist im Editor enthalten. Die folgenden Quellen öffnen sich auf Ihren Klick in einem neuen Tab und benötigen eine Internetverbindung. Dokumentinhalte werden dabei nicht übergeben.'));
  const list = element('ul'); for (const key of ['layers','bsi'] as const) { const li = element('li'); li.append(helpLink(key)); list.append(li); } host.append(list);
}
