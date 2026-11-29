# OSCAL Offline Editor

OSCAL Offline Editor is a German-language desktop browser app for local OSCAL
JSON files. It supports the eight JSON models in OSCAL 1.2.3 and selected older
model versions. It can link documents in a workspace, edit native fields, resolve
supported profiles, validate against bundled schemas, and export revised files.

1. Download the runtime ZIP from the [v0.4.0 release](https://github.com/adrianweidig/oscal-offline-editor/releases/tag/v0.4.0).
2. Extract the ZIP and open `index.html` in a desktop browser. The app runs offline.
3. Select **Öffnen** to open local JSON files. The `examples/concept/` folder
   contains eight fictional documents you can open together.
4. Select **Bearbeitung erlauben** to edit. Select **Exportieren** to review the
   changes and download a revised JSON file. The original stays on disk.

Each JSON file can be up to 16 MiB. Complex files may reach the parser's structural
limits first. The app checks the bundled schemas and selected references. Your
organization is responsible for approving security plans and assessment evidence.
The model coverage and limits are documented in
[OSCAL support](https://github.com/adrianweidig/oscal-offline-editor/blob/v0.4.0/docs/oscal-support.md)
and [known limitations](https://github.com/adrianweidig/oscal-offline-editor/blob/v0.4.0/docs/known-limitations.md).

The ZIP includes the MIT license for the editor, third-party notices, and
checksums. Keep the applicable license notices with redistributed copies.
