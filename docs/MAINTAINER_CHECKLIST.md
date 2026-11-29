# Maintainer-Checkliste

- Prüfe bei Abhängigkeitsupdates die fixierten Versionen, Lizenzhinweise und
  den npm-Audit. Bestätige neue OSCAL-Schemafassungen mit Hash und Herkunft.
- Prüfe Release-Commit, Tag, Lizenztexte, SBOM und den heruntergeladenen ZIP-Hash
  nach dem [Releaseprozess](RELEASE_PROCESS.md).
- Prüfe, ob der in der [Sicherheitsrichtlinie](../SECURITY.md) genannte
  vertrauliche Meldeweg aktiv ist.
- Bearbeite Fehlerberichte mit fiktiven Reproduktionen. Halte die
  [bekannten Grenzen](known-limitations.md) bei Änderungen am Import aktuell.
