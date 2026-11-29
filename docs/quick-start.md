# In wenigen Schritten starten

1. Die ZIP-Datei vollständig entpacken.
2. **index.html** doppelt anklicken. Der Editor öffnet sich im vorhandenen Browser.
   Es wird nichts installiert; ein Server ist nicht erforderlich.
3. **Öffnen** anklicken und die zusammengehörigen JSON-Dateien auswählen.
   Die acht Dateien im Ordner **examples/concept** gehören zusammen und enthalten
   ausschließlich fiktive Organisationsdaten. Auch exportierte Datenpakete lassen sich öffnen.
4. Im **Überblick** den Informationsverbund und seine Anforderungen ansehen.
   **Anforderungen** öffnet die Liste; ein Klick auf eine Zeile zeigt die Angaben rechts.
5. **Bearbeitung erlauben** anklicken. Status, Begründung, zuständiges Team und
   Nachweise eintragen und **Änderungen übernehmen** wählen.
6. Unter **Umsetzung** Systeme, Komponenten und Inventar pflegen; unter **Prüfungen**
   Prüfplan und Ergebnisse dokumentieren. **Risiken & Maßnahmen** und **Nachweise**
   enthalten die zugehörigen Fachformulare.
7. **Bericht erstellen** erzeugt einen HTML-Bericht. Diesen öffnen und im Browser
   **Drucken → Als PDF speichern** wählen.
8. **Dateipaket exportieren** wählen, Vorschau prüfen und ZIP herunterladen.
   Das Paket enthält die ausgewählten JSON-Dateien und bei Auswahl Bericht, CSV und Anlagen.
   Zum späteren Weiterarbeiten dieses Datenpaket im Editor wieder öffnen.

**Wichtig:** Erst der Export legt eine Datei ab. Schließen Sie den Browser
nach Änderungen erst, wenn der gewünschte Stand heruntergeladen wurde.

## Neu anlegen

**Sicherheitskonzept erstellen** führt durch Organisation, Geltungsbereich,
Katalog oder Profil und fachliche Angaben. Weitere Dokumente entstehen in den
passenden Arbeitsbereichen. **Neu** bietet zusätzlich die bisherige Neuanlage
einzelner Kataloge, Komponentendefinitionen und Mappings.

Alle neuen Dokumente verwenden OSCAL 1.2.3. Ein Katalog beschreibt Anforderungen,
eine Komponentendefinition wiederverwendbare Umsetzungen. Das SSP dokumentiert
den konkreten Informationsverbund. Ein Mapping beschreibt die Beziehung zwischen
Anforderungen und stellt keine Umsetzungsbewertung dar.

## Darstellungen und Nachweise

Unter **Anforderungen** wechseln **Tabelle**, **Graph** und **Auswertung** bei
erhaltenen Filtern. Ein Balkensegment führt zu den passenden Anforderungen.
Die Gesamtbewertung ist eine bewusste Einschätzung der Verantwortlichen; sie
wird nicht automatisch aus Komponentenbewertungen oder Prüfergebnissen errechnet.

Ein Nachweis enthält Titel, Beschreibung, Fundstelle und Dokumentstand.
**Anlage auswählen** fügt eine bewusst ausgewählte Datei hinzu. Sie wird
unverändert mit Prüfsumme im Datenpaket abgelegt. Der Editor öffnet keine Anlage automatisch.

**Darstellung** bietet Hell, Dunkel und die Systemeinstellung.
**Hilfe** enthält Erläuterungen und Links zu NIST und BSI.
Nur das bewusste Öffnen eines solchen Links benötigt eine Internetverbindung.

## Weiterpflegen

JSON-Dateien und Datenpakete werden im DMS, in Git oder einem geregelten Ordner
abgelegt und versioniert. Der Editor führt keine Dateihistorie, automatische
Speicherung, Benutzerverwaltung oder Synchronisierung. **Rückgängig** gilt
nur innerhalb der laufenden Sitzung. **Strg+S** öffnet die Exportvorschau.

Originaldateien werden nicht überschrieben. Bei geänderten Dokumenten ist der Export als
neue Revision mit neuer UUID und Änderungszeit vorausgewählt. Ein ausdrücklich gewählter
Entwurf behält diese Revisionsmetadaten; die fachliche Versionsnummer bleibt manuell.
Der Browser entscheidet über den tatsächlichen Downloadordner. Prüfen Sie dort
die gespeicherte Datei. Ein gültiges OSCAL-Schema bestätigt die Struktur, nicht
die Wirksamkeit einer Sicherheitsmaßnahme oder die Annahme durch eine bestimmte Stelle.

Die ausführliche Anleitung steht unter **CONCEPT-WORKFLOW.md** im Programmpaket
und in der eingebetteten Hilfe.
