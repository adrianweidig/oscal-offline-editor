# Reproduzierbare Release-Artefakte

Das Repository liefert eine statische Anwendung. Zur Nutzung ist ausschließlich
ein vorhandener geeigneter Browser nötig: `index.html` doppelklicken. Alle
folgenden Kommandos betreffen die Entwicklung und Paketproduktion.

```sh
npm ci --ignore-scripts
npm run build
npm run check
npm run test:ui
npm run release
npm run verify:release
npm run test:repro
```

`release/` enthält das Laufzeit-ZIP mit Versions-/Commitnamen, `SBOM.cdx.json`,
`toolchain-inventory.json`, `provenance.json`, `SHA256SUMS` und `build-run.json`.
Das ZIP hat ein eindeutiges Wurzelverzeichnis. Es enthält `index.html`, eine
deutsche und englische Betriebsanleitungen, Lizenztexte, fiktive OSCAL-Beispiele
und Nachweise.
Es enthält keine EXE, Node-Installation, `.git`, Caches oder realen OSCAL-Daten.

`scripts/release.mjs` nutzt eine ausdrückliche Payload-Allowlist. Nachträglich
in `dist/` abgelegte andere Dateien werden nicht ungeprüft mitgepackt. Die
Quellmaterialliste wird aus Git ermittelt; unversionierte, nicht ignorierte
Dateien sind im Source-Digest enthalten und ein schmutziger Stand ist markiert.
Für Freigaben ist ein sauberer Commit erforderlich.

`SOURCE_DATE_EPOCH` überschreibt den sonst aus dem Commit abgeleiteten
Zeitstempel. Der Paketbau schreibt die ZIP-Zeitstempel in UTC. Gleiche Quellen,
Toolchain, Plattform und Epoche ergeben dieselben ZIP-, SBOM-, Provenance- und
Inventarbytes. Plattformbezogene Toolchainfelder dürfen zwischen Betriebssystemen
abweichen. Der tatsächliche
lokale Buildlauf wird separat in `build-run.json` erfasst und ist naturgemäß
nicht bytegleich. Dieser selbst berichtete Nachweis ist keine SLSA-Attestation.
Sein Integritätswert steht separat in `CONTEXT-SHA256SUMS`, damit er die
Prüfung der reproduzierbaren Lieferdateien nicht verfälscht.

`npm run verify:release` prüft äußere SHA-256-Werte, alle Payload-Checksummen,
ZIP-Pfade und den Abgleich mit der Prüfsummenliste im Paket, das CycloneDX-1.7-Schema,
eindeutige Komponenten- und Referenzkennungen sowie Provenance-Subjects.
`npm run test:repro` baut in UTC und Europe/Berlin und vergleicht die Artefakthashes.
Ein sauberer Klon plus `npm ci`
ist zusätzlich erforderlich, um Abhängigkeit von lokalem Zustand auszuschließen.

`node scripts/source-artifact.mjs` erzeugt ein weiteres ZIP mit `git archive`
aus dem Commit und Release Notes mit Branch, Commit, Ereignis, Actor und
UTC-Zeitpunkt. Der Workflow veröffentlicht Build-Artefakte mit begrenzter Laufzeit.
`SOURCE-SHA256SUMS` bindet Quell-ZIP und Release Notes an ihre konkreten Bytes.
Der Maintainer versieht den geprüften Commit mit dem Tag `v` plus der Version aus
`package.json` und veröffentlicht das Laufzeit-ZIP, die äußeren Prüfsummen und
die Nachweise auf GitHub Releases.

## CI und Abhängigkeiten

GitHub Actions führt die Prüfungen bei Pull Requests und Pushes auf `main` und
`master` sowie manuell unter Windows und Linux aus. Die Workflows besitzen nur
Leserechte am Repository; sie erzeugen weder Tags noch Veröffentlichungen.
Dependabot prüft npm wöchentlich und Actions monatlich. Neue Versionen werden
erst nach den lokalen Prüfungen übernommen.

## Freigabecheckliste

1. Sauberen Commit sowie Lizenz- und Schemamanifeste prüfen.
2. Die oben genannten Build-, Test-, Browser- und Releasekommandos ausführen.
3. ZIP, SBOM, Provenance, Lizenztexte und Prüfsummen kontrollieren.
4. ZIP in einen neuen Ordner entpacken und `index.html` ohne Netzwerk testen.
5. ZIP und Prüfnachweise veröffentlichen. Den Download ohne Anmeldung öffnen
   und dessen SHA-256-Wert mit dem geprüften lokalen Paket vergleichen.

Die veröffentlichten Pakete sind unsigniert. Organisationen legen vor dem
Einsatz mit eigenen Daten Zielbrowser, Zielhardware, Ablage und Freigabe fest.
Für eine verwaltete Verteilung dient ein getrennt bestätigter SHA-256-Wert als
Referenz.
