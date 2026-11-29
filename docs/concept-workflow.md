# Sicherheitskonzept bearbeiten

Der Arbeitsbereich verbindet einen Informationsverbund mit seiner Anforderungsgrundlage
und den ausgewählten Umsetzungs-, Prüfungs- und Maßnahmendokumenten. Einzelne OSCAL-Dateien
bleiben unabhängig davon nutzbar. Alle Änderungen bleiben bis zum Export im Arbeitsspeicher.

## Dokumente und Arbeitsbereiche

| Fachliche Aufgabe | OSCAL-Dokument und Bedienung |
| --- | --- |
| Referenzanforderungen pflegen | Katalog: Titel, Statements, Unteranforderungen, Parameter, Prüfziele und Quellen |
| Geltende Anforderungen festlegen | Profil: Quellen, Checkbox-Auswahl, Zusammenführung und Anpassungen; aufgelösten Katalog erzeugen |
| Anforderungen vergleichen | Mapping: gerichtete Zuordnung mit Bedeutung und Begründung |
| Vorlagen wiederverwenden | Komponentendefinition: Komponenten, Fähigkeiten und zugeordnete Umsetzungen |
| IST-Zustand dokumentieren | SSP: Geltungsbereich, Systemgrenzen, Inventar, Komponenten, Zuständigkeiten und konkrete Umsetzung |
| Prüfungen planen | Prüfplan: Umfang, Prüfziele, Methoden, Tätigkeiten, Rollen und Termine |
| Feststellungen dokumentieren | Prüfergebnisse: Beobachtungen, Nachweise, Befunde und Risiken |
| Risiken behandeln | Maßnahmenplan: Risiken, Maßnahmen, Fristen und Meilensteine |

Die Navigation **Überblick · Anforderungen · Umsetzung · Prüfungen · Risiken & Maßnahmen ·
Nachweise** führt zu den fachlichen Aufgaben. Ein Klick auf eine Tabellenzeile oder einen
Graphknoten öffnet das Formular rechts. Bei schmalen Fenstern ersetzt das Formular die
Liste; **Schließen** kehrt zu unveränderten Filtern und Auswahl zurück. Struktur und JSON
sind zusätzliche Dokumentansichten.

**Sicherheitskonzept erstellen** führt durch Organisation, Anforderungsgrundlage,
Geltungsbereich und fachliche Angaben. Neue Dokumente verwenden OSCAL 1.2.3.
Im Bereich **Umsetzung** können Komponentenvorlagen nach Vorschau übernommen werden.
Die Gesamtbewertungen des Verbunds werden dadurch nicht gesetzt.

## Anforderungsgrundlage und Referenzen

Ein Profil verarbeitet Auswahl, Zusammenführung und Anpassungen. Unterstützt sind
verschachtelte Imports, Back-Matter-Verweise, Auswahl über IDs oder Muster, Ein- und
Ausschluss von Unteranforderungen, flache oder vorhandene Gliederung, eigene Gruppen
mit geordnetem Einfügen sowie Parameteränderungen und Ergänzen/Entfernen von Inhalten.
Es gelten die gebündelten Schemas der importierten Version. Nicht eindeutig
zusammenführbare gleichnamige Anforderungen werden als Fehler ausgewiesen.

Nicht vorhandene oder mehrdeutige Quellen führen zu einer unvollständigen Grundlage.
Es gibt keinen automatischen Abruf. Internetadressen lassen sich im Überblick einer
ausdrücklich geöffneten Datei zuordnen. Beim Paketexport werden vorgeschlagene Änderungen
auf Paketdateinamen vor dem Herunterladen angezeigt.

Anforderungen werden mit Quelldokument und Objektpfad identifiziert. UUID- und ID-Verweise
werden im jeweiligen Dokument und seinen Modellimports aufgelöst. SSP und Prüfergebnisse
verwenden den geltenden, aufgelösten Anforderungssatz. Unbeteiligte Dateien erfüllen keine
fehlenden UUID-Verweise.

## Selbstbewertung, Umsetzung und Prüfung

Der Gesamtstatus wird manuell am SSP-Anforderungseintrag festgelegt:
**Erfüllt, Teilweise erfüllt, Nicht erfüllt, Nicht bewertet, Nicht anwendbar**.
Eine Bewertung benötigt eine Begründung. Zuständigkeit, Bemerkungen und Nachweisfundstellen
stehen daneben. Native OSCAL-Umsetzungszustände, Komponentenbewertungen und Prüfbefunde
bleiben davon getrennt.

Unter **Prüfbefund dokumentieren** wird ein gültiges Statement oder Prüfziel der ausgewählten
Anforderung vorgeschlagen. Fehlt ein Prüfziel, kann es ausdrücklich am Katalog oder Profil
ergänzt werden. Ein Risiko lässt sich in einem ausgewählten Maßnahmenplan weiterbearbeiten.
Die Methode zur Risikobewertung und fachliche Entscheidungen bleiben bei der Organisation.

Die Organisationsangaben verwenden den bestehenden Namensraum
`urn:oscal-editor:organization:v1` und die Properties `assessment-status`,
`assessment-reason`, `responsible-team`, `evidence` und bei Ressourcen `document-version`.
Es gibt keine automatische Übertragung einer Komponentenbewertung auf den ganzen Verbund.

## Auswertung und Graph

Die Balken zählen jede Anforderung des geltenden Satzes genau einmal. Zusätzliche
Komponenten erhöhen die Zahl nicht; Gruppen und Textteile sind keine Anforderungen.
Die optionale Quote ist **vollständig erfüllt / anwendbar**. Nichtanwendbarkeit wird aus dem
Nenner ausgeschlossen, Teilbewertungen erhalten keine Teilpunkte.

Suche, Gruppe, Komponente, Zuständigkeit, Status und Nachweisstand gelten beim Wechsel
zwischen Tabelle, Graph und Auswertung weiter. Segmente führen zu den zugehörigen Zeilen.
Farbe wird durch Muster, Zahlen und eine Zahlentabelle ergänzt. Der Graph nutzt feste
Ebenen, Tastatursteuerung, Bezugstiefe, Beziehungstypen und Zoom. Über 200 Knoten wird
zusammengefasst; die vollständigen ausgewählten Beziehungen bleiben tabellarisch zugänglich.

## Übergabe und Wiederaufnahme

**Bericht erstellen** erzeugt ein eigenständiges HTML mit A4-Druckansicht. Den Bericht
öffnen und im Browser **Drucken → Als PDF speichern** wählen. Standard ist der gesamte
Verbund; ein gefilterter Auszug wird ausdrücklich ausgewählt und bezeichnet.

**Dateipaket exportieren** bietet JSON, CSV, Bericht und ausgewählte Anlagen an. Anlagen
werden unter relativen Paketpfaden mit SHA-256-Prüfsummen aufgenommen. Sie werden weder
ausgeführt noch automatisch geöffnet. Ein solches Datenpaket kann über **Öffnen** wieder
eingelesen werden. JSON-Dateinamen müssen eindeutig sein. Paketimporte werden vor der
Übernahme vollständig geprüft.

Grenzen: 64 JSON-Dateien, weiterhin 16 MiB pro JSON und 32 MiB insgesamt. Zusätzlich
höchstens 128 Anlagen, 16 MiB je Anlage und 64 MiB Anlagen insgesamt. ZIP-Verzeichnis,
Dateipfade, Namenskollisionen, Größe und SHA-256 werden beim Einlesen geprüft.

Bei geänderten Dokumenten ist der Export als neue Revision mit neuer UUID und Änderungszeit
vorausgewählt. Ein ausdrücklich gewählter Entwurf behält die bisherigen Revisionsmetadaten.
Die fachliche Dokumentversion wird manuell gepflegt. Originaltexte unveränderter Dateien
bleiben bytegleich. DMS/Git übernehmen Ablage, Freigabe und Versionierung.

## Nachlesen

Die Modellaufteilung folgt der [NIST-Übersicht](https://pages.nist.gov/OSCAL/learn/concepts/layer/overview/).
Die Profilschritte sind in der [NIST-Profilverarbeitung](https://pages.nist.gov/OSCAL/learn/concepts/processing/profile-resolution/)
beschrieben. Für Grundschutz und Grundschutz++ liefert die
[BSI-Bibliothek](https://github.com/BSI-Bund/Stand-der-Technik-Bibliothek) öffentliche Quelldateien.
Diese Quellen sind in der eingebetteten Hilfe verlinkt.
