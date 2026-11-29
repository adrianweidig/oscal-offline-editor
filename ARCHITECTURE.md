# Architektur

Das vollständige JSON-Dokument bleibt als Text plus AST die maßgebliche
Datenquelle. Das abgeleitete JavaScript-Objekt dient der Schemaprüfung; es wird
niemals als vollständige Exportvorlage neu serialisiert. Ein Feldwechsel ersetzt
nur das adressierte Token. Strukturelle Formulare nutzen gezielte JSON-Edits;
unbetroffene Tokens und Erweiterungen bleiben erhalten. Nur beim expliziten
Neuanlegen wird ein neues Dokument serialisiert. Rohtext wird erst nach
expliziter Übernahme akzeptiert.

| Grenze | Implementierung |
| --- | --- |
| Datei → UTF-8 | `src/app/files.ts`, FileReader, fataler TextDecoder |
| Text → AST | `src/core/json/document.ts`, jsonc-parser, lexikalische Vorprüfung |
| Text → Arbeitskopie | `src/core/changes/state.ts`, Identitätsbindung, Tokenänderung, Undo-Deltas |
| Modell → Schema | `src/core/oscal/detect.ts`, exakte lokale Registry |
| Schema/Fachprüfung | `src/core/validation/validate.ts`, separat beschriftete Befunde |
| Referenz → ausgewähltes Ziel | `src/core/references/resolve.ts`, Ankerindex und Zyklenerkennung |
| Profil → geltender Katalog | `src/core/domain/profile.ts`, Auswahl, Zusammenführung, Anpassungen, revisionsgebundener Cache |
| Dokumente → Sicherheitskonzept | `src/core/domain/concept.ts`, qualifizierte Anforderungen, Beziehungen, Filter und Zählregeln |
| Fachmodell → Formular | `src/core/domain/workflow.ts`, exakte Formulardeskriptoren, kontrollierte Änderungen |
| Sicherheitskonzept → Fachansichten | `src/ui/workbench.ts`, Tabellen, gemeinsames Formular und Kontextaktionen |
| Datengrundlage → SVG/HTML | `src/ui/visuals.ts`, `src/ui/report.ts`, Graph, Balken, Druckbericht ohne aktive Dokumentinhalte |
| AST → DOM | `src/ui/components/dom.ts`, textContent und textarea.value |
| Fachaktionen → Text | `src/core/domain/model.ts`, gezielte jsonc-parser-Edits, Bewertungseigenschaften, CSV-Ableitung |
| Geführte Erstellung → Dokument | `src/ui/forms/wizard.ts`, Formularzustand, Vorschau, NIST-Schema, Web-Crypto-UUIDs |
| Dokument → Tabelle | `src/ui/table.ts`, Filter/Sortierung/Pagination und Detailformulare |
| Hilfe → öffentliche Quelle | `src/ui/help.ts`, feste URLs, ausdrücklicher Klick ohne Opener/Referrer |
| Auswahl ↔ Übergabepaket | `src/core/domain/package.ts`, begrenztes Entpacken, Manifest, Pfade und SHA-256 für JSON/Anlagen |
| Vorschau → Export | `src/app/main.ts`, Bindung an aktuellen Text und Arbeitsbereich |
| Quellcode → HTML | `scripts/build.mjs`, esbuild-IIFE, CSP-Hashes, Ajv-Standalone |
| HTML → Lieferartefakt | `scripts/release.mjs`, Allowlist, SBOM, Provenance, SHA-256 |

Keine Laufzeit-Module, keine fetch-Aufrufe, keine Server- oder Persistenzschicht.
19 offizielle NIST-Schemas werden ausschließlich beim Build kompiliert.
Das HTML enthält CSS und Skript; keine lokalen Cross-Origin-Module oder
zusätzlich lesbaren Schema-Dateien sind zur Laufzeit erforderlich.

JSON-Pointer folgen RFC 6901. Objekt-/Arrayknoten bleiben generisch navigierbar.
Die Oberfläche zeigt maximal 200 Baumtreffer pro Seite, 80 direkte Formularfelder,
50 Tabellenzeilen pro Seite, 100 Validierungsmeldungen und 200 Differenzeinträge gleichzeitig. Vollständige
Daten bleiben im Roh-JSON erhalten. Das verhindert sehr große DOM-Bäume,
ersetzt aber keine harte Browser-RAM-Grenze.

Siehe [Bedrohungsmodell](docs/threat-model.md) und
[Unterstützungsumfang](docs/oscal-support.md).
