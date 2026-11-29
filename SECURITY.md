# Sicherheitsrichtlinie

## Unterstützter Stand

Die aktuelle Release-Linie ist 0.4.x. Der Maintainer stellt Korrekturen in
neuen Offlinepaketen bereit. Nutzer laden Aktualisierungen manuell von der
[Release-Seite](https://github.com/adrianweidig/oscal-offline-editor/releases).

## Vertrauliche Meldung

Melde Schwachstellen vertraulich über
[Report a vulnerability](https://github.com/adrianweidig/oscal-offline-editor/security/advisories/new).
Verwende für die Beschreibung und Reproduktion fiktive OSCAL-Daten.

Eine Meldung sollte Produkt-/Browserfassung, Auswirkung, betroffene Funktion
und ein synthetisches Reproduktionsbeispiel enthalten. Der Maintainer bestätigt
den Eingang, bewertet Reichweite und Abhilfe und stimmt Veröffentlichung und
Update mit der meldenden Stelle ab.

## Sicherheitsgrenzen

Unvertrauenswürdige Dateien dürfen weder Code ausführen noch Datenübertragung,
zusätzliche Dateizugriffe oder stille Dokumentänderungen auslösen. Der
Schreibschutz ist eine lokale Bedienkontrolle, keine Benutzerverwaltung.
Exporte sind bewusst ausgelöste neue Downloads, deren tatsächlicher Zielordner
und Schreibabschluss vom Browser verwaltet werden.

Die Hilfe enthält fest hinterlegte öffentliche Quellen. Nur deren bewusster
Aufruf öffnet einen neuen Tab ohne Opener und Referrer. Importierte Dokumentlinks
bleiben inaktiv. Die Laufzeit enthält keine automatischen Netzwerkaufrufe;
aktive Skripte, Stile, Schemata und Schriften sind in `index.html` gebündelt.
Die Content Security Policy blockiert Verbindungen und fremde aktive Inhalte.
UUIDs neuer Einträge verwenden Web Crypto. CSV-Exporte
neutralisieren führende Formelfragmente; ZIP-Dateinamen werden gegen Pfade,
Gerätebezeichnungen und Mehrdeutigkeiten geprüft. Nachweisangaben sind
Dokumentation, kein Beleg ihrer fachlichen oder kryptografischen Gültigkeit.

Der Schutz setzt einen vertrauenswürdigen Browser, Betriebssystem und
Release-Verteilweg voraus. Browsererweiterungen, Betriebssystemtelemetrie,
Auslagerungsdatei, Downloadhistorie und fremde Prozesse werden nicht kontrolliert.
Vertrauliche Inhalte gehören nur auf geeignete, organisatorisch freigegebene
Rechner und Datenträger. Schemaerfolg ist keine fachliche Freigabe.

Für eine kontrollierte Bereitstellung ist der SHA-256-Wert des Release-ZIP mit
einem getrennt freigegebenen Referenzwert zu vergleichen. Der entpackte
Programmordner sollte nur lesbar sein; vertrauliche Exporte gehören nicht dort
oder in automatisch synchronisierte Ordner. Ein aktueller freigegebener Browser
ohne unnötige Erweiterungen bleibt Teil der Betriebsabsicherung.

Keine Zertifizierung, BSI-Freigabe, SLSA-Stufe oder vollständige WCAG-Konformität
wird behauptet. Prüfsummen belegen Integrität gegenüber einer vertrauenswürdigen
Referenz; sie ersetzen keine verwaltete Signatur. Weitere Grenzen stehen in
`docs/threat-model.md` und `docs/known-limitations.md` im Quellrepository.
