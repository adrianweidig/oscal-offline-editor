# Bekannte Grenzen

- Der Editor ist keine BSI-Freigabe, Zertifizierung oder fachliche Bestätigung
  der dokumentierten Sicherheitsmaßnahmen. Ein empfängerbezogenes
  Einreichungsprofil muss mit der jeweiligen Stelle abgestimmt werden.
- Unbekannte Modell-/Versionskombinationen und nicht exakt darstellbare Zahlen
  bleiben nur lesbar. Es gibt keine automatische Migration oder Reparatur.
- Schema- und Referenzprüfungen decken nicht die gesamte fachliche OSCAL-Semantik,
  Rollenlogik, Wirksamkeit von Maßnahmen oder Echtheit von Nachweisen ab.
- Organisationsbewertungen verwenden `urn:oscal-editor:organization:v1`.
  Native OSCAL-Umsetzungszustände und Prüfergebnisse bleiben getrennt.
- Der Editor begrenzt einzelne JSON-Dateien auf 16 MiB und den Arbeitsbereich
  auf 32 MiB JSON-Daten. Zusätzlich gelten Grenzen für die Anzahl der Dateien,
  die Verschachtelung und die JSON-Token. Der vollständige NIST-Katalog für
  SP 800-53 Rev. 5 aus `oscal-content` v1.4.0 überschreitet das Limit von einer
  Million Token. Den geprüften LOW-Baseline-Katalog konnte der Editor
  bearbeiten und als Revision exportieren. Die synchrone Verarbeitung großer
  Dateien kann den Browser vorübergehend beanspruchen.
- Anlagen werden nur bewusst ausgewählt und unverändert mit SHA-256 aufgenommen.
  Die Prüfsumme bestätigt Paketbytes, nicht Inhalt, Herkunft oder Schadstofffreiheit.
- Es gibt keinen Server, Autosave, Wiederherstellungsverlauf, Benutzerverwaltung,
  appseitige Verschlüsselung oder interne Versionierung. Ablage, Freigabe und
  Versionierung erfolgen im DMS, in Git oder einem geregelten Ordner.
- Der Browser verwaltet Downloadpfad und Schreibabschluss. Browsererweiterungen,
  Betriebssystemspuren und anderer Hostverkehr liegen außerhalb der Anwendung.
- Die Organisation legt Zielbrowser, Zielhardware und das Verfahren zur
  Freigabe der Anwendung für eigene OSCAL-Daten fest. Das öffentliche
  Paket wird mit SHA-256-Prüfsummen ausgeliefert und ist unsigniert.
