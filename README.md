# OSCAL Offline Editor

![OSCAL Editor: lokal öffnen, prüfen und als Arbeitskopie exportieren](docs/assets/hero.svg)

Ein Editor und Viewer für alle acht JSON-Modelle von OSCAL 1.2.3 auf Desktop-PCs.
ISB und Admins dokumentieren Anforderungen, konkrete Umsetzung, Prüfungen,
Risiken und Nachweise im gemeinsamen Sicherheitskonzept.
Die Anwendung läuft aus einer einzigen HTML-Datei über `file://`, vollständig
ohne Server oder Laufzeitinstallation. Versionierung und Freigaben bleiben im DMS oder Git.

**English** · Single-file desktop browser editor for OSCAL JSON with a German interface. Files stay local. The support matrix and limitations describe validation coverage and export behaviour. [llms.txt](llms.txt)

[Release 0.4.0 herunterladen](https://github.com/adrianweidig/oscal-offline-editor/releases/tag/v0.4.0) ·
[English quick start](docs/quick-start.en.md) · [MIT-Lizenz](LICENSE)

[Schnellstart](docs/quick-start.md) · [OSCAL-Unterstützung](docs/oscal-support.md) ·
[Sicherheitskonzept und Übergabe](docs/concept-workflow.md) ·
[Sicherheitsgrenzen](SECURITY.md) · [Prüfnachweise](docs/verification.md) ·
[Architektur](ARCHITECTURE.md) · [Releaseprozess](docs/RELEASE_PROCESS.md)

## Start ohne Installation

1. Geprüftes Release-ZIP in einen lokalen Ordner entpacken.
2. `index.html` per Doppelklick in einem freigegebenen Browser öffnen.
3. Über **Öffnen** JSON-Dateien auswählen oder mit **Neu** ein Dokument geführt erstellen.
4. Im **Arbeitsbereich** den Informationsverbund auswählen. **Bearbeitung erlauben**
   aktiviert Änderungen; **Sicherheitskonzept erstellen** führt durch eine Neuanlage.
5. **Exportieren**, Befunde und Differenz prüfen und die neue Datei
   herunterladen. Bei Befunden ist eine ausdrückliche Bestätigung erforderlich.

Für den lokalen Entwicklungsstand liegt der Einstieg nach dem Build unter
`dist/index.html`. Das Release enthält acht zusammengehörige fiktive Dateien unter
`examples/concept/` sowie einen einzelnen Übungskatalog. Node.js, Webserver, Browsererweiterung und
Administratorrechte sind für den Betrieb nicht erforderlich.

## Funktionen

- Arbeitsbereich mit bis zu 64 ausdrücklich ausgewählten JSON-Dateien.
- Geführte Erstellung aller acht Modelle mit Fachformularen und Vorschau (OSCAL 1.2.3).
- SSP als gemeinsamer Kontext für Anforderungen, Umsetzung, Prüfungen, Risiken und Nachweise.
- Profile auswählen, zusammenführen, anpassen und als aufgelösten Katalog exportieren.
- Direkte Tabellenformulare, SVG-Graph und gestapelte Balken mit denselben Filtern.
- Tabellen mit Textsuche, Gruppen-/Komponenten-/Statusfilter, Sortierung und Pagination.
- Anforderungen, Komponenten und Zuordnungen ergänzen, bearbeiten und entfernen.
- Katalog auf Komponenten anwenden; Erfüllungsgrad, IST-Umsetzung, Begründung,
  Verantwortlichkeit, Nachweisangaben und Bemerkungen dokumentieren.
- Eigenständigen HTML-Auditorenbericht mit A4-Druckansicht, CSV und JSON exportieren.
- Wieder einlesbare Datenpakete mit ausgewählten Anlagen und SHA-256-Prüfsummen.
- Übersicht, Tabelle, Struktur, JSON und Änderungen; Hell, Dunkel oder Systemdarstellung.
- Eingebettete Anleitung und bewusst zu öffnende öffentliche NIST-/BSI-Quellen.
- Modellformulare für Parameter, Unteranforderungen, Inventar, Rollen und Prüfziele;
  Struktur und JSON bleiben ergänzende Expertenansichten.
- Vollständiges Roh-JSON mit ausdrücklicher, atomarer Übernahme.
- 19 versionierte Offline-Schemas; Schemafehler und zusätzliche Befunde getrennt.
- Lokale Referenzen, fehlende und mehrdeutige Ziele sowie Zyklen erkennen.
- Undo/Redo, Differenz zum Original, kontrollierter Download als Arbeitskopie.
- Unberührte JSON-Token, unbekannte Felder und Arrayreihenfolgen erhalten.
- Unbekannte Versionen und nicht exakt darstellbare Zahlen bleiben nur lesbar;
  der unveränderte Originaltext kann weiterhin exportiert werden.

Die Anwendung verwendet keine Telemetrie, keine automatischen Abrufe und keine
appseitige dauerhafte Speicherung. Prosa und importierte Links sind Text.
Nur fest hinterlegte Hilfelinks öffnen nach Anklicken einen getrennten Tab. Die
[Sicherheitsrichtlinie](SECURITY.md) und die [Datenschutzhinweise](docs/privacy.md)
beschreiben Netzwerk- und Hostgrenzen.

## Entwicklung

Buildvoraussetzung: Node.js 24.x, verifiziert mit 24.15.0 und npm 11.14.0.
Abhängigkeiten werden exakt über `package-lock.json` fixiert. npm-Installationsskripte
sind deaktiviert. Das plattformspezifische esbuild-Paket muss verfügbar sein.

```sh
npm ci --ignore-scripts
npm run build
npm run check
npx playwright install chromium firefox
npm run test:ui
npm run release
npm run verify:release
npm run test:repro
```

Eine erstmalige Entwicklerinstallation benötigt Paket-/Browserdownloads. Nach
Bereitstellung des npm-Caches kann `npm ci --offline --ignore-scripts` verwendet
werden. Der Build lädt keine Schemas oder anderen Materialien nach. Die
Offlinegarantie betrifft das fertige Produkt, nicht eine leere Entwicklerumgebung.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `src/app/` | Dateiein-/ausgabe, Arbeitsbereich und UI-Abläufe |
| `src/core/` | JSON, OSCAL-Erkennung, Änderungen, Referenzen, Validierung und Grenzen |
| `src/ui/` | Sichere DOM-Helfer, Formulare, Labels, HTML und CSS |
| `schemas/` | Unveränderte NIST-JSON-Schemas und Hashmanifest |
| `tests/` | Synthetische Fixtures, Unit-, Round-Trip-, Sicherheits- und Browsertests |
| `scripts/` | Build, statische Gates, SBOM, Release und Reproduzierbarkeit |
| `docs/` | Bedienung, Modellumfang, Sicherheitskonzept, Betrieb und Prüfnachweise |
| `licenses/` | Unveränderte NIST- und Buildschema-Lizenztexte |
| `dist/`, `release/` | Generierte, nicht versionierte Lieferartefakte |

## Automatisierung und Lieferung

GitHub Actions führen CI auf Windows und Linux sowie einen separaten
Artefaktworkflow bei Push/Merge auf `main`/`master` aus. Es entstehen ein
Laufzeit-ZIP, CycloneDX-1.7-SBOM, Toolchain-Inventar, Prüfsummen, selbst berichtete
Provenance und ein mit `git archive` erzeugtes Quell-ZIP. Der Maintainer
veröffentlicht prüfbare Laufzeitpakete unter
[GitHub Releases](https://github.com/adrianweidig/oscal-offline-editor/releases).

Docker/GHCR sind für diese serverlose Dateianwendung nicht vorgesehen. Der
[Releaseprozess](docs/RELEASE_PROCESS.md) erläutert CI, Prüfung,
Integritätsgrenzen und organisatorische Freigabe.

## Bekannte Grenzen und Lizenz

Dies ist eine Entwicklungsversion, keine BSI-Freigabe, Zertifizierung oder
Zusicherung für einen ungetesteten Zielbrowser. Es gibt keine automatische
Versionsmigration, vollständige OSCAL-Fachprüfung oder elektronische Signatur.
Die Bewertungseigenschaften sind dokumentiert; ein
empfängerbezogenes Importprofil ist nicht zugesichert. Das Komponentendokument
liefert die anforderungsbezogene Datenbasis für ein IT-Sicherheitskonzept und
ersetzt kein vollständiges SSP oder Akkreditierungsverfahren.
Große Dateien werden kontrolliert begrenzt; eine reale
BWI-/Herkules-Hardwareabnahme steht aus.

Der Editor steht unter der [MIT-Lizenz](LICENSE). Für die mitgelieferten
Drittkomponenten gelten die [jeweiligen Lizenzhinweise](THIRD_PARTY_NOTICES.md).
Fehlerberichte und Tests verwenden ausschließlich fiktive Daten.

Fragen zur Bedienung und vertrauliche Meldungen laufen über die in
[Support](SUPPORT.md) beschriebenen Wege. Beiträge sind willkommen.
Die [Hinweise für Beiträge](CONTRIBUTING.md) beschreiben die lokalen Prüfungen.
