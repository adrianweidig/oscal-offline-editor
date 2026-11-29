# Drittkomponenten und Lizenzhinweise

Die MIT-Lizenz für den Editor steht in `LICENSE`.

## Im Produkt enthalten

| Bestandteil | Fassung | Zweck | Lizenz / Urheber |
| --- | --- | --- | --- |
| jsonc-parser | 3.3.1 | Scanner und strikter JSON-AST | MIT, Microsoft Corporation |
| lossless-json | 4.3.1 | `isSafeNumber` und numerische Hilfsfunktionen | MIT, Jos de Jong |
| fflate | 0.8.3 | ZIP-Export ausgewählter OSCAL-Dateien und CSV-Berichte | MIT, Arjun Barrett |
| ajv-formats | 3.0.1 | Vorkompilierte Formatprüfungen | MIT, Evgeny Poberezkin |
| Ajv | 8.20.0 | Codevorlagen der erzeugten Validatoren; Compiler nur im Build | MIT, Evgeny Poberezkin |
| NIST OSCAL-JSON-Schemas | 1.1.2, 1.1.3, 1.2.1, 1.2.2, 1.2.3 | 19 exakt zugeordnete Offlinevalidatoren | CC0-1.0 und vollständige NIST-Nutzungshinweise |

NIST ist Quelle der unveränderten Schemas. Ihre für das Produkt erzeugten
JavaScript-Validatoren sind technische Ableitungen vom 4. September 2026,
keine von NIST herausgegebene Softwarefassung. Die vollständigen NIST-Hinweise
liegen je Version im Lizenzordner, beispielsweise `licenses/NIST-OSCAL-1.1.3.md`. Bibliothekslizenzen
werden beim Release aus den tatsächlich installierten Paketen unter `licenses/`
beigelegt. Die generierte `SBOM.cdx.json` benennt Komponenten, Hashes, Quellen
und Beziehungen; Paket-Hashes beziehen sich auf npm-Tarballs, Schema-Hashes
auf Originalschemata. Der Produkt-Hash bezieht sich auf `index.html`.

## Build- und Testmaterialien

TypeScript, esbuild, Acorn, Ajv, internationale Ajv-Formate, fflate, YAML,
Playwright und axe werden als fixierte Entwicklungswerkzeuge eingesetzt.
Alle direkten, transitiven und optionalen Plattformpakete mit Integrität und
Lizenz stehen in `toolchain-inventory.json`, getrennt von der Produkt-SBOM.
axe-core und seine Playwright-Anbindung stehen unter MPL-2.0 und werden nur
für Tests verwendet; sie sind kein Teil des Browserprodukts.

Die CycloneDX-1.7-Schemas dienen ausschließlich der Buildprüfung. Ihre Quellen
und Hashes stehen in `scripts/schemas/manifest.json`; der vollständige
Apache-2.0-Lizenztext liegt unter `licenses/CycloneDX-specification-1.7.txt`.
Die genannten Lizenztexte gelten für die jeweiligen Drittkomponenten.
