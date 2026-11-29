# OSCAL Editor

Statische Offline-Anwendung für ausgewählte lokale OSCAL-JSON-Dateien.
TypeScript-Quellen, klassisches gebündeltes Browser-Skript, kein Backend.

- Vor Änderungen `git status --short` prüfen; bestehende Arbeit erhalten.
- `npm ci --ignore-scripts`, `npm run build`, `npm run check`, `npm run test:ui`.
- Release: `npm run release`, `npm run verify:release`, `npm run test:repro`.
- Keine automatischen Laufzeit-Netzwerkzugriffe, Persistenz, Telemetrie oder fremden Assets.
  Ausschließlich fest hinterlegte Hilfelinks dürfen nach bewusstem Anklicken in
  einem neuen Tab ohne Opener und Referrer geöffnet werden (Nutzerauftrag).
- Originaltext und unbekannte Felder erhalten. Keine stille Migration oder
  Metadatenänderung. Kritische Parser-, Round-Trip- und UI-Gates ausführen.
- Keine Secrets oder realen schutzbedürftigen Daten in Code, Tests oder Logs.
- Schemata nur explizit und mit Herkunft, Version, Lizenz und Hash aktualisieren.
- Öffentliche APIs nicht unbegründet ändern. Neue Abhängigkeiten exakt pinnen.
- UI in Deutsch mit Umlauten; Texte in `src/ui/i18n/de.ts` bündeln.
- Dokumentation muss tatsächliche Grenzen und ausgeführte Tests wiedergeben.
- CI und Release-Artefakte mitpflegen. Docker/GHCR nur bei echtem neuen Bedarf.
- Produktlizenz, Signierung und organisatorische Abnahme nicht erfinden.
