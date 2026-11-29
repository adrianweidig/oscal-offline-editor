import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const run = timezone => execFileSync(process.execPath, ['scripts/release.mjs'], {
  env: { ...process.env, TZ: timezone }, stdio: 'inherit', windowsHide: true,
});
run('UTC');
const before = await fs.readFile('release/SHA256SUMS', 'utf8');
run('Europe/Berlin');
const after = await fs.readFile('release/SHA256SUMS', 'utf8');
assert.equal(after, before, 'Die Zeitzone des Builds darf die Release-Hashes nicht verändern.');
console.log('Reproduzierbarkeit bestätigt: ZIP, SBOM, Provenance und Toolchain-Inventar in UTC und Europe/Berlin bytegleich.');
