# OSCAL-Unterstützung

Schemastand geprüft am 4. September 2026. Verwendeter offizieller NIST-Release:
[OSCAL 1.2.3](https://github.com/usnistgov/OSCAL/releases/tag/v1.2.3).
Die Architektur verwendet ausschließlich NIST-JSON-Schemas im Dialekt Draft 7.
Quellen, Versionen und vollständige SHA-256-Werte stehen im Quellrepository
unter `schemas/manifest.json`; Originalschemata werden unverändert aufbewahrt.
Jede Schema- und Lizenzdatei wird beim Build gegen ihr Manifest geprüft.

| OSCAL-Version | Exakt gebündelte Modelle |
| --- | --- |
| 1.1.2 | Component Definition |
| 1.1.3 | Catalog, Profile, Component Definition, SSP, Assessment Plan, Assessment Results, POA&M |
| 1.2.1 | Mapping Collection |
| 1.2.2 | Component Definition, Mapping Collection |
| 1.2.3 | Alle acht genannten Modelle einschließlich Mapping Collection |

Dies sind 19 Modell-/Versionskombinationen. Andere Kombinationen werden
generisch angezeigt und bleiben schreibgeschützt. Die Version stammt aus
`metadata.oscal-version`, das Modell aus der einzigen erkannten Modellwurzel.
Importiertes `$schema` verändert die Auswahl nicht. Zwei erkannte Modellwurzeln
oder eine fehlende Version erlauben keine spezialisierte Bearbeitung.

## Ansichten und Änderungen

Die Assistenten erstellen alle acht Modelle in OSCAL 1.2.3. Der SSP bildet den
gemeinsamen Kontext. Fachliche Tabellen, Formulare, Graph und Balkendiagramme
verbinden Anforderungen, Umsetzung, Prüfungen, Risiken und Nachweise.
Formulardeskriptoren und Validatoren stammen aus der jeweiligen gebündelten Version.
Mapping Collections mit einem einzelnen `mappings`-Objekt oder einem Array behalten
ihre Form. Struktur, JSON und die bisherigen Dokumenttabellen bleiben zusätzlich verfügbar.

„Katalog anwenden“ erstellt eine separate Komponentenbeschreibung mit
Anforderungsreferenzen. Status, Begründung, Verantwortlichkeit und Nachweisangaben
werden als dokumentierte eigene OSCAL-Properties geführt. Den gesamten Ablauf
einschließlich Organisationsdokumentation, Profil, SSP und Prüfung beschreibt
die Anleitung „Sicherheitskonzept bearbeiten“. Sie liegt im Laufzeitpaket
als `CONCEPT-WORKFLOW.md` vor.
Ein empfängerbezogenes Einreichungsprofil wird nicht behauptet.

`oscal-version` und die Modellwurzel sind gegen implizite Migration gesperrt.
Andere Metadaten bestehender Dokumente ändern sich nur durch bewusste Eingabe.
Neue Dokumente und Einträge erhalten UUIDv4 aus `crypto.getRandomValues`.
Das Neuanlegen setzt einmalig einen Zeitstempel. Bei geänderten Dokumenten ist der Export
als neue Revision mit neuer UUID und Änderungszeit vorausgewählt; ein ausdrücklich gewählter
Entwurf behält die Angaben. Die fachliche Version bleibt manuell.

BSI- und Projekt-Properties bleiben unverändert als Name, Wert und Namensraum
sichtbar. Beispielsweise `sec_level`, `target_object_categories`, `modal_verb`,
`action_word`, Schutzziele, `schutzbedarf`, `rolle` und `mapping-bsi-it-grundschutz`.
Externe Namensraum-CSV-Dateien werden nicht nachgeladen. Es gibt keine
zusätzliche BSI-spezifische Vererbungslogik außerhalb der OSCAL-Profilschritte.
Profile unterstützen Importketten, Auswahl, flache oder bestehende Gliederung,
eigene Gruppen, Parameteränderungen und Anpassungen. Nicht eindeutig zusammenführbare
Kennungen und fehlende Quellen verhindern eine vollständige Auflösung.

## Verlustfreiheit und Validierung

Ein unveränderter akzeptierter Text wird exakt exportiert, einschließlich
Whitespace und Zahlenlexemen. Bearbeitete skalare Token werden deterministisch
als JSON dargestellt; andere Token und die Reihenfolge von Arrays bleiben
erhalten. Eine reine Formatierungs-/Objektschlüsselreihenfolgeänderung wird
ebenfalls in der Differenz gekennzeichnet. Eine unbekannte Erweiterung kann
einen Schemafehler auslösen; sie wird niemals entfernt.

`isSafeNumber` prüft die ursprünglichen Zahlenlexeme vor Änderungen. Zahlen
außerhalb genauer JavaScript-Repräsentierbarkeit führen zu Nur-Lesen und
ausgelassener Schemaprüfung, damit gerundete Werte keine falsche Bestätigung
erhalten. Doppelte Schlüssel und ungültige Unicode-Surrogate werden abgewiesen.

Ajv-Standalone benötigt zur Laufzeit weder Codegenerierung noch einen
Schemadownload. Zur Begrenzung fehlerhafter großer Daten stoppt die offizielle
Schemaprüfung am ersten Fehler; nach Korrektur folgt der nächste. UUID-Duplikate,
UUID-Format, fehlende Referenzen, Anforderungskennungen, Mappingziele in eindeutig
geöffneten Dokumenten und Zyklen sind separate zusätzliche Prüfungen.
Es gibt keine vollständige OSCAL-semantische Prüfung, Rollen-Fachvalidierung
oder Validierung der konkreten Sicherheitsmaßnahmen einer Organisation.
