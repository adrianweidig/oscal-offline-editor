# Bedrohungsmodell

Stand: Entwicklungslinie 0.3.0, 6. September 2026. Dieses Modell beschreibt
Angriffswege und Sicherheitsgrenzen der implementierten lokalen Anwendung.
Die Szenarien sind Prüfhypothesen, keine Behauptung nachgewiesener Schwachstellen.
Eine getrennte Architekturprüfung der Stufe 0.1.0 hat die Grenzen von Eingabe, Zahlenbearbeitung,
Referenzen und Release-Verpackung überprüft; die abgeleiteten Korrekturen sind
durch Regressionstests abgesichert. Es handelt sich nicht um einen vollständigen
unabhängigen Produktaudit.

## 1. System, Datenfluss und wirksame Ressourcen

Der Browser lädt ein klassisches Skript und CSS aus derselben HTML-Datei.
Ausdrücklich ausgewählte Dateien gelangen über FileReader in den Parser.
Originaltext und AST bleiben maßgeblich; eine abgeleitete JavaScript-Ansicht
dient der Offlinevalidierung und den abgeleiteten Fachansichten. Änderungen werden als neue
Textfassung übernommen und erst nach Prüfung und Vorschau heruntergeladen.

In 0.2.0 kommen Assistenten, strukturelle Edits, neue UUIDs über Web Crypto,
Bewertungseigenschaften, CSV- und ZIP-Export hinzu. CSV-Zellen werden zitiert
und führende Formelfragmente neutralisiert. ZIP-Namen dürfen keine Pfade,
Gerätenamen oder gleichnamigen ausgewählten Dateien enthalten. Unbekannte
Eigenschaften außerhalb expliziter Änderungen bleiben erhalten. Statusangaben
sind Selbstauskünfte; Nachweise werden nicht automatisch abgerufen oder geprüft.

In 0.3.0 kommen Profile, der SSP-Kontext, SVG-Ansichten, statische Berichte und
der Import eigener ZIP-Datenpakete hinzu. Referenzen bleiben dokumentabhängig;
Internetadressen benötigen eine ausdrückliche Zuordnung zu ausgewählten Dateien.
Profilzyklen und Verarbeitungstiefe sind begrenzt. Gleiche Anforderungskennungen
unterschiedlicher Quellen werden nicht als gleichwertig zusammengelegt.

ZIP-Dekompression begrenzt Einträge und entpackte Bytes während der Verarbeitung.
Pfadtraversierung, absolute Pfade, Windows-Gerätenamen und Kollisionen ohne
Beachtung der Groß-/Kleinschreibung werden abgewiesen. JSON-Dateien und Anlagen
werden erst nach Manifest-, SHA-256-, Größen- und Parserprüfung übernommen.
Vorhandene SHA-256-Angaben zu ausgewählten Anlagen müssen ebenfalls übereinstimmen.
Anlagen bleiben Bytes und werden nur ausdrücklich heruntergeladen. Inhaltliche
Unbedenklichkeit, Echtheit oder Schadsoftwarefreiheit ergeben sich daraus nicht.
Der Bericht verwendet Textknoten, inaktive Fundstellen, eine eigene CSP und
keine Skripte. Bereitgestellte Anlagen erhalten Downloadlinks; ihr späteres
Öffnen außerhalb des Editors unterliegt den Regeln des Zielgeräts.

Die Hilfe enthält feste öffentliche Quellenlinks. Ausschließlich ein bewusster
Klick öffnet einen getrennten Tab ohne Opener und Referrer. Keine Werte aus
importierten Dateien bestimmen diese URLs. Die CSP bleibt unverändert streng.
Diese Erweiterungen werden mit gezielten Kern-/Browsertests geprüft; eine neue
unabhängige Sicherheitsabnahme wird damit nicht behauptet.

| Komponente / Ressource | Wirksame Berechtigung und Bedeutung | Codebeleg |
| --- | --- | --- |
| Dateieingabe | Nur File-Objekte aus Benutzerauswahl oder Drop; striktes UTF-8 und Größenprüfung | `src/app/files.ts:2`, `src/app/main.ts:183` |
| JSON-Grenze | Lexikalische Grenzen vor dem rekursiven Bibliotheksparser; Schlüssel-, Unicode- und Zahlenprüfung | `src/core/json/document.ts:18` |
| Dokumentzustand | Originaltext, Arbeitskopie und begrenzte Deltahistorie im RAM; Schreibschutz als Bedienkontrolle | `src/core/changes/state.ts:6` |
| Offlinevalidatoren | Nur gebündelte Modell-/Versionskombinationen; keine benutzerdefinierten Schemas oder Remote-Resolver | `src/core/oscal/detect.ts:11`, `src/core/validation/validate.ts:12` |
| Ausgewählte Referenzziele | Dateinamen und lokale Anker; Objektidentität trennt gleichnamige Arbeitskopien | `src/core/references/resolve.ts:21` |
| UI | Textknoten und native Formulare; Daten erhalten keine DOM- oder Skriptbefugnis | `src/ui/components/dom.ts:1`, `src/ui/forms/fields.ts:6` |
| Export | Neue Blob-Datei nach aktueller Validierung/Vorschau; keine Schreibberechtigung auf Quelldateien | `src/app/main.ts:175`, `src/app/files.ts:15` |
| Buildmaterialien | Vertrauenswürdiger Quellcode, npm-Lockfile, NIST-Schemas und Compiler; Buildcode kann mit Entwicklerrechten laufen | `scripts/build.mjs:21`, `scripts/sbom.mjs:12` |
| Release | Explizite Dateiliste, Hashes und selbst berichtete Provenance; keine authentifizierte Signatur | `scripts/release.mjs:30`, `scripts/release.mjs:35` |
| CI | Repository lesen und geprüfte Artefakte hochladen; keine Veröffentlichungs- oder Tagrechte | `.github/workflows/ci.yml:8`, `.github/workflows/release-artifact.yml:6` |

Mermaid-Quelle: [threat-model.mmd](threat-model.mmd).

```text
Unvertrauenswürdige JSON-Datei
  -> [Benutzerauswahl / File API / UTF-8- und Größenprüfung]
  -> [Lexikalische Grenzen / etablierter Parser / Schlüsselprüfung]
  -> Originaltext + AST + abgeleitete Validierungsansicht im RAM
       -> gebündelte Offlinevalidatoren
       -> ausgewählte weitere Dokumente: Namen / Anker / Zyklen
       -> Textdarstellung und kontrollierte Formulare
       -> atomare Arbeitskopie / Undo / Redo
       -> aktuelle Prüfung + Differenz + bewusste Exportentscheidung
       -> UTF-8-Blob -> neuer Browserdownload -> lokale Arbeitsdatei

Quellcode + Lockfile + versionierte Schemas
  -> vertrauenswürdiger Buildrechner / geprüfte Werkzeuge
  -> index.html + Lizenztexte + SBOM + Prüfsummen + Provenance
  -> kontrollierter Verteilweg
  -> vertrauenswürdiger Zielbrowser und Betriebssystem

Kein automatischer Datenfluss aus der Anwendung zu Netzwerk, Cloud, Nachbar-Dateien,
Browserdatenbanken oder automatisch geöffneten Ressourcen.
```

## 2. Schutzwerte, Angreifer und Vertrauensgrenzen

Schutzwerte sind die Vertraulichkeit der OSCAL-Inhalte, unverfälschte Originale
und Arbeitskopien, Verfügbarkeit, nachvollziehbare Änderungen, authentische
Release-Herkunft sowie Integrität von Schemas und Buildmaterialien. Auch eine
schemaformal gültige Datei kann sachlich falsch, vertraulich oder irreführend
sein. Die Anwendung kann diese fachliche Bewertung nicht ersetzen.

Ein Dateiautor kann sämtliche Bytes einer vom Benutzer geöffneten Datei
einschließlich Namen, Prosa, Links, UUIDs, Zahlen und Schemaangaben bestimmen.
Ein kompromittierter Upstream kann Buildpakete oder Schemas manipulieren.
Ein Angreifer mit Schreibzugriff auf den Verteilordner kann das gesamte Produkt
austauschen. Benutzerfehler können Änderungen verwerfen oder falsche Exporte
freigeben. Browsererweiterungen und lokale Schadsoftware besitzen gegebenenfalls
weitergehende Hostrechte als die Anwendung.

| Grenze | Unvertrauenswürdige Seite | Sicherheitsentscheidung |
| --- | --- | --- |
| Datei → Parser | Bytes, Dateityp, Größe, Komplexität | Abweisen vor Zustandsübernahme; Dateiendung genügt nicht |
| Parser → Modell | JSON-Werte, Schlüssel, Zahlenpräzision | Originaltext maßgeblich; keine Normalisierung, Migration oder Schemaauswahl durch `$schema` |
| Modell → UI | Prosa, Ressourcen, HTML, Links | Ausschließlich Text; keine Ressourcen laden oder Links automatisch öffnen |
| Dokument → Dokument | Gleichnamige Dateien, Anker, Pfade, Zyklen | Nur ausgewählte Objekte; Mehrdeutigkeit melden; Pfade gewähren keinen Dateizugriff |
| UI → Export | Entwürfe, veraltete Vorschau, Benutzerentscheidung | Atomare Übernahme, aktuelle Zustandsbindung, Warnungsbestätigung, neuer Dateiname |
| Abhängigkeiten → Build | npm-Pakete, Actions, Schemafassungen | Exakte Versionen, Hashes, Installationsskripte aus, Prüfung vor Aktualisierung |
| Build → Release | Lokale Dateien und möglicherweise verschmutzter Arbeitsbaum | Payload-Liste, SBOM, Materialhashes, Dirty-Markierung, Clean-Build-Nachweis |
| Release → Zielrechner | Austauschbares ZIP, HTML und Prüfsummen | Separat vertrauenswürdiger Hash oder verwaltete Signatur; Browser/OS organisatorisch freigeben |

Annahmen: Browser und OS sind vertrauenswürdig und sicher unterstützt; Benutzer
wählen die zu bearbeitenden Dateien bewusst; Release und Vergleichshash stammen
aus einem kontrollierten Verteilweg. Der Editor besitzt keine Konten, Rollen-
autorisierung, Servergeheimnisse oder automatischen Dateisystemzugriff. Der
Buildrechner ist eine eigene Vertrauensdomäne und nicht Teil des Offlineprodukts.

## 3. Priorisierte Szenarien und Gegenmaßnahmen

Priorität bedeutet Prüf- und Abhilfereihenfolge bei Eintritt, nicht die Einstufung
eines aktuellen Befunds. Betriebs- und Ressourcenbeschränkungen stehen unter
[Bekannte Grenzen](known-limitations.md), ausgeführte Messungen unter
[Ausgeführte Prüfungen](verification.md).

| Priorität / Szenario | Voraussetzung und Auswirkung | Implementierte Gegenmaßnahme / Beleg | Restgrenze oder nächste Absicherung |
| --- | --- | --- | --- |
| Hoch: XSS über Prosa, Eventhandler, Links | Manipulierte Datei wird geöffnet; Code könnte Inhalte lesen oder verändern | Textknoten, keine HTML-/Markdown-Ausführung; Protokollklassifizierung; getestete Script-/Connect-CSP. `src/ui/components/dom.ts:1`, `src/core/security/limits.ts:40`, `tests/ui/editor.spec.mjs` | Spätere formatierte Prosa braucht neue Analyse, Sanitizer und Tests |
| Hoch: unbemerkter Datenabfluss | Eingebettete URLs oder eingeführte Netzwerkfunktion | Keine Netzwerk-API im Runtimecode; aktive Assets gebündelt; CSP und beobachteter Offline-Kernablauf. `scripts/scan.mjs:9`, `SECURITY.md` | Hosttelemetrie, Browsererweiterungen und Betriebssystemverkehr liegen außerhalb des Tests |
| Hoch: falscher Round-Trip / Zahlenrundung | Unbekannte Erweiterungen, große oder ungewöhnliche Zahlen | Originaltext/Token erhalten; unsafe numbers nur lesbar; Zahlenformulare vor Umwandlung prüfen. `src/core/json/document.ts:18`, `src/core/changes/state.ts:57`, `tests/integration/roundtrip.test.mjs` | Sprachübergreifende fachliche Zahlensemantik bleibt beim empfangenden System zu prüfen |
| Hoch: manipulierte Schemaangabe oder Migration | Angreifer setzt `$schema` oder ändert Modell/OSCAL-Version | Registry aus tatsächlicher Wurzel und Version; keine Remote-Refs; Migration abgewiesen. `scripts/build.mjs:21`, `src/core/oscal/detect.ts:11`, `src/core/changes/state.ts:30` | Neue offizielle Fassungen nur durch geprüften Produktbuild |
| Hoch: kompromittiertes Release | Angreifer kann ZIP/HTML ersetzen | Hashlisten, SBOM-HTML-Bindung, explizite Verpackung, Materialprovenance. `scripts/release.mjs:30`, `scripts/verify-release.mjs` | Gemeinsamer Austausch von Paket und Hash bleibt möglich; Signierung und Verteilvertrauen organisatorisch offen |
| Hoch: kompromittierte Buildabhängigkeit | Abhängigkeit, Compiler oder CI-Code manipuliert | Lockfile, exakte direkte Versionen, Integrity-Felder, keine Installationsskripte, Audit, Lizenzen, feste Action-Commits | Absichtlich ausgeführte Buildwerkzeuge haben Entwicklerrechte; isolierter Builder und Review erforderlich, keine SLSA-Stufe |
| Mittel: tiefe / große Datei oder ReDoS | Import innerhalb großer Grenzwerte; UI kann blockieren | Lexikalische Tiefen-/Tokenlimits, Datei-/Array-/Stringlimits, feste Schemaquellen, keine Regex aus Benutzerdaten; paginierte Ausgabe. `src/core/json/document.ts:18`, `src/core/security/limits.ts:1` | Synchrone Schemaprüfung kann trotz Grenzen Zeit/RAM beanspruchen; kein harter Prozess-RAM-Deckel, Zielhardwaretest offen |
| Mittel: Prototype Pollution / doppelte Schlüssel | Reservierte oder mehrfach definierte Schlüssel | Abweisung vor `JSON.parse`, Maps für Indizes, eigene Properties im Validator. `src/core/json/document.ts:52`, `tests/security/inputs.test.mjs` | Seltene legitime Erweiterungen mit reservierten Namen werden ebenfalls abgewiesen |
| Mittel: Referenzzyklus / falsches Ziel | Zyklische Imports, tausende gleiche Anker, gleichnamige Dateien | Begrenzter Arbeitsbereich, linearer Ankerindex, Zyklusprüfung, Mehrdeutigkeit und exakte Dokumentidentität. `src/core/references/resolve.ts:7`, `src/core/references/resolve.ts:52` | Keine vollständige OSCAL-UUID-Typ- oder Importauflösungssemantik |
| Mittel: veraltete Exportfreigabe | Benutzer ändert Daten oder Arbeitsbereich nach Prüfung | Validierung und Vorschau an aktuellen Text und Dokumentrevisionen gebunden; Warnungen erneut bestätigen. `src/app/main.ts:41`, `src/app/main.ts:175` | Browser meldet keinen verlässlichen Download-Schreibabschluss |
| Mittel: versehentliches Überschreiben / Verwerfen | Bedienfehler, Tab schließen, Rohentwurf nicht übernommen | Nur-Lesen-Start, Arbeitskopie, Undo/Redo, Dirty-Status, Entwurfs-/Schließwarnung, neuer Exportname. `src/core/changes/state.ts:6`, `src/app/main.ts:35` | Benutzer kann im Browser selbst einen bestehenden Downloadpfad wählen; kein Autosave bei Absturz |
| Mittel: manipuliertes Beispiel / fachliche Irreführung | Formal gültige, aber falsche oder fremdlizenzierte Inhalte | Gleiche Importprüfungen für alle Dateien; nur synthetisches Beispiel ausgeliefert; keine automatische Behördenfreigabe | Fachliche Freigabe und Inhaltsrechte durch Verantwortliche bewerten |
| Mittel: Lizenzverletzung / falsches Branding | Ungeprüfter Viewer-Code, Logos oder Daten übernommen | Eigene neutrale UI; keine Viewer-/BSI-Assets; Lizenzinventar und unveränderte Notices. `THIRD_PARTY_NOTICES.md` | Produktlizenz und organisatorischer Rechteinhaber sind zu entscheiden |
| Niedrig bis hoch je Host: lokale Datenspuren | OS, Browserhistorie, Swap, synchronisierter Downloadordner | Keine appseitige Persistenz; Betriebshinweise. `docs/privacy.md` | Datenträger-/Hostschutz und sichere Exportablage sind Aufgabe des Betreibers |

## 4. Schweregradkalibrierung und Prüfumfang

**Kritisch** wäre eine ohne zusätzliche Hostkompromittierung erreichbare
Codeausführung außerhalb des Browsers oder ein systematischer breit wirksamer
Release-Angriff. Dafür liegt in dieser Initialisierung kein Nachweis vor.
**Hoch** wäre bestätigte Ausführung importierter Inhalte, Exfiltration oder
stille Dokumentkorruption im normalen Ablauf. **Mittel** sind kontrollierbare
Verfügbarkeitsprobleme, irreführende Referenz-/Freigabezustände oder begrenzter
Verlust einer ungespeicherten Arbeitskopie. **Niedrig** sind begrenzte
Darstellungs- und Diagnoseprobleme ohne Vertrauensgrenzüberschreitung.
Tatsächliche Einstufungen brauchen Reproduktion, Datenfluss und Angreiferrechte.

Geprüft werden Parser-/Schlüssel-/Unicodegrenzen, verlustfreie Tokenbearbeitung,
Referenzen, atomare Änderungen, Offlinevalidatoren, CSP und Kernabläufe in zwei
Browsern sowie Build-/SBOM-/Releaseintegrität. Ein vollständiger Betriebssystem-
Netzwerkmitschnitt, Langzeit-Fuzzing, vollständige Normkonformität und reale
Zielhardwareabnahme wurden nicht durchgeführt. Die jeweils ausgeführten
Kommandos und Grenzen stehen in [verification.md](verification.md).
