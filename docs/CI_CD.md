# Automatisierte Prüfungen und Artefakte

Der [CI-Workflow](../.github/workflows/ci.yml) prüft Pull Requests und Änderungen
in den Hauptbranches unter Windows und Linux. Er installiert die fixierten
Abhängigkeiten, baut die App und führt Typprüfung, Tests, npm-Audit, Browser-
und Paketprüfungen aus.

Der [Artefaktworkflow](../.github/workflows/release-artifact.yml) baut Laufzeit-
und Quell-ZIPs für Änderungen in den Hauptbranches. Er hält seine Artefakte
30 Tage vor. Die Schritte zur Veröffentlichung eines dauerhaften Downloads
stehen im [Releaseprozess](RELEASE_PROCESS.md).
