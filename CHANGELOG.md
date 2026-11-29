# Änderungen

## 0.4.0 – 29. November 2026

- Überarbeitete Oberfläche: 48-px-Kommandozeile und Dokumentleiste statt hohem Kopfbereich,
  neue Statuszeile mit Datei, OSCAL-Version, Bearbeitungsmodus, Prüfergebnis und Arbeitsbereichsstand.
- Gedeckte, warme Palette mit einem Akzent für Zustand und Primäraktion; gesättigte Farbe bleibt
  der fachlichen Bewertung vorbehalten. Statusangaben als getönter Chip mit Punkt statt Vollrundung.
- Feldbeschriftungen in gemischter Schreibung; Versalien nur noch in Tabellenköpfen und im Modellkürzel.
- Feste Schriftgradskala, 4-px-Radien (6 px an Tafeln und Tabellen), eine dezente Schattenstufe,
  Bedienelemente 30 px, Tabellenzeilen 36 px, Monoschrift für Kennungen, Pointer und Zahlen.
- Änderungsbadge erscheint nur bei nicht übernommenen oder ungespeicherten Eingaben; der ruhige
  Zustand steht in der Statuszeile und gibt den Platz für den Dokumenttitel frei.
- Startseite und Handbuch als linierte Listen statt Karten; Rückgängig/Wiederholen als
  Symbolschaltflächen mit unveränderter Beschriftung für Screenreader.
- Auditorenbericht an Akzent und Schriftstapel angeglichen; Druckpalette unverändert.
- Grundschutz++-Balken benennen die konkrete Praktik statt einer mehrfach wiederholten Obergruppe.
- Die SSP-Übersicht bündelt sechs Kennzahlen, eine dauerhaft erreichbare Struktur,
  eine gruppierte Auswertung, offene Klärpunkte und verbundene Dokumente.
- Geänderte Dateien werden standardmäßig als neue OSCAL-Dokumentrevision exportiert; der alternative
  Entwurf mit unveränderten Revisionsmetadaten ist in der Vorschau eindeutig gekennzeichnet.
- Native Aussagen, Prüfziele und Profilfilter berücksichtigen den wirksamen OSCAL-Namensraum und
  behandeln gleichnamige Erweiterungen nicht mehr als native OSCAL-Semantik.
- Der Lockfile verwendet `fast-uri` 3.1.9. Damit sind die vier vom npm-Audit gemeldeten Befunde behoben.
- Der Paketbau setzt ZIP-Zeitstempel in UTC. Der Reproduktionstest vergleicht Builds in UTC und Europe/Berlin.

## 0.3.0 – 6. September 2026

- SSP als gemeinsamer Arbeitskontext mit sechs fachlichen Bereichen und direkter Bearbeitung.
- Formulare und geführte Neuanlage für alle acht Modelle, einschließlich Prüfplan, Ergebnissen und Maßnahmen.
- Profilauflösung, Importketten und ausdrücklich zugeordnete Quellen.
- Gesamtbewertung getrennt von Komponentenumsetzung und Prüfbefunden; gemeinsame Filter und Zählregeln.
- SVG-Graph, gestapelte Balken, Auditorenbericht und A4-Druckansicht.
- Wieder einlesbare Datenpakete, ausgewählte Anlagen mit SHA-256 und sichtbare Exportänderungen.
- Dateilimit auf 64 JSON-Dateien erweitert; zusammenhängende fiktive Beispiele und zusätzliche Prüfungen.

## 0.2.0 – 5. September 2026

- Geführte Erstellung für Kataloge, Komponenten und Mappings mit NIST-Schemaprüfung.
- Neue Oberfläche mit direkten Ansichten, filterbarer/sortierbarer Tabelle und Hell-/Dunkelauswahl.
- Kataloge auf Komponenten anwenden und den organisationsbezogenen IST-Zustand bewerten.
- Status, Begründung, Zuständigkeit, Nachweisangaben und Bemerkungen in OSCAL pflegen.
- CSV-Bericht mit Dokumentkontext und Soll-/IST-Angaben sowie ZIP-Übergabe zusammengehöriger Dateien.
- Eingebettete Anleitung und Quellenlinks nur nach Anklicken; keine automatische Datenübertragung.
- Zusätzliche Referenzprüfungen für Anforderungs- und Mappingkennungen.
- Versionsverwaltung bleibt extern; kein DMS-, Git-, Mehrbenutzer- oder Serverdienst.

## 0.1.0 – 4. September 2026

- Erste statische Offline-Anwendung mit schreibgeschütztem Dateiimport.
- Verlustfreier JSON-Textkern, Formular-/Rohbearbeitung, Undo/Redo und Exportvorschau.
- 19 gebündelte NIST-Schemas und ausgewählte lokale Referenzauflösung.
- Synthetische Golden- und Sicherheitstests, Browserprüfungen und Releaseinventar.
- Produktlizenz, organisatorische Freigabe und Signierung bleiben offen.
