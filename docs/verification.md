# Ausgeführte Prüfungen

Am 29. November 2026 wurde OSCAL Editor 0.4.0 unter Windows 11 mit Node.js
24.15.0 und npm 11.14.0 geprüft. Die mitgelieferten Organisations- und Nachweisdaten
sind fiktiv.

| Prüfung | Ergebnis |
| --- | --- |
| Build und Typprüfung | Eigenständige `dist/index.html` mit 19 gebündelten Offline-Schemafassungen; TypeScript-Prüfung bestanden |
| Kern-, Integrations- und Sicherheitstests | 74 Tests bestanden; statische Laufzeit-, Schema-, Lizenz- und Dokumentationsgates bestanden |
| Browserprüfung | 34 Fälle in Chromium und Firefox bestanden, einschließlich Bearbeitung und Export eines unveränderten öffentlichen NIST-Katalogs als Eingabe |
| Offlinebetrieb | Doppelklickstart über `file://`, alleinstehende HTML-Datei und Kernabläufe ohne beobachtete HTTP-/WebSocket-Anfrage geprüft |
| OSCAL-Arbeitsbereich | Acht verbundene Modelle, Profilauflösung, SSP, direkte Fachformulare, Tabelle, Graph, Balken, Bericht sowie Paketexport und Wiederimport geprüft |
| Verlustfreiheit | Unveränderte Originale bytegleich; unbekannte Felder, Zahlenlexeme und Arrayreihenfolgen außerhalb gezielter Änderungen erhalten |
| Organisationsauswertung | Fünf Bewertungszustände, Begründung, Zuständigkeit, Nachweise, Filter sowie eindeutige Zählung bei mehreren Komponenten geprüft |
| Große Beispieldaten | Verbund mit 1.000 Anforderungen und zusätzlichen Systemen in beiden Browsern geprüft; die Messung ist keine Leistungszusage für Zielgeräte |
| Bericht und Paket | Skriptfreier HTML-Bericht, A4-Druckdarstellung, CSV, Pfad-/Namensgrenzen, Größenlimits und SHA-256-Prüfungen bestanden |
| Abhängigkeiten | `npm audit --audit-level=low` meldete nach dem Update auf `fast-uri` 3.1.9 keine Schwachstellen |
| Release | Laufzeit-ZIP, CycloneDX-SBOM, Provenance und Prüfsummen geprüft. Die Builds in UTC und Europe/Berlin lieferten dieselben Hashes |

Für `npm run test:real` und die beiden Browserfälle über `OSCAL_REAL_FILE` diente
der offizielle [NIST SP 800-53 Rev. 5 LOW-Baseline-Katalog](https://github.com/usnistgov/oscal-content/blob/bc8a528770033611df899b3d52703fb3dc91a20d/nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_LOW-baseline-resolved-profile_catalog.json)
als Eingabe. Die OSCAL-1.1.3-Datei war schemagültig. Der Editor exportierte die
gewünschte Änderung als Revision. Der Originalkatalog blieb bytegleich.

Automatische Zugänglichkeitsprüfungen, lokale Browsermessungen und Schemavalidierung
ersetzen keine Nutzungsstudie, Screenreader-Abnahme, fachliche Freigabe oder
vollständige Betriebssystem-Netzwerkanalyse. Maßgeblich für ein konkretes Paket
sind dessen Commit und `release/SHA256SUMS`.
