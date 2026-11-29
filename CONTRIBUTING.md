# Beiträge zum OSCAL Offline Editor

Beschreibe im Issue den betroffenen OSCAL-Modelltyp, die Version und das erwartete
Verhalten. Füge ein kleines fiktives Beispiel bei. Melde Schwachstellen vertraulich
über den in der [Sicherheitsrichtlinie](SECURITY.md) genannten Weg.

Installiere für Änderungen Node.js 24.15.0 und führe die folgenden Prüfungen aus.

```sh
npm ci --ignore-scripts
npm run build
npm run check
npx playwright install chromium firefox
npm run test:ui
```

Der Pull Request nennt die geprüften Fälle. Prüfe bei Änderungen an OSCAL-Daten
auch, ob der Export unbekannte Felder und unveränderte JSON-Teile erhält. Änderungen
am Paketbau durchlaufen zusätzlich die Prüfungen im [Releaseprozess](docs/RELEASE_PROCESS.md).
