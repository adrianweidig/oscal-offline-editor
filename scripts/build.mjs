import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import standalone from 'ajv/dist/standalone/index.js';

const hash = b => createHash('sha256').update(b).digest('hex');
const manifest = JSON.parse(await fs.readFile('schemas/manifest.json', 'utf8'));
await fs.mkdir('src/generated', { recursive: true });
await fs.mkdir('dist', { recursive: true });
await fs.mkdir('build', { recursive: true });
const imports = [], registry = [];
const formSchemas = {};
for (const [i, entry] of manifest.schemas.entries()) {
  const raw = await fs.readFile(entry.path);
  if (hash(raw) !== entry.sha256) throw new Error(`Schema-Hash weicht ab: ${entry.path}`);
  const schema = JSON.parse(raw);
  {
    const compact = (value, names = false) => {
      if (Array.isArray(value)) return value.map(v => compact(v));
      if (!value || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).filter(([key]) => names || !['description','$id','$schema','title','examples'].includes(key)).map(([key,v]) => [key,compact(v,['properties','definitions','$defs','patternProperties'].includes(key))]));
    };
    formSchemas[entry.version+'/'+entry.model] = compact(schema);
  }
  if (schema.$schema !== 'http://json-schema.org/draft-07/schema#') throw new Error('Ungeprüfter Schema-Dialekt');
  // All references must resolve inside this immutable release schema. No remote loader exists.
  function checkRefs(v) {
    if (!v || typeof v !== 'object') return;
    if (typeof v.$ref === 'string' && !v.$ref.startsWith('#')) throw new Error(`Externer Schema-Verweis: ${v.$ref}`);
    Object.values(v).forEach(checkRefs);
  }
  checkRefs(schema);
  const ajv = new Ajv({ strict: false, allErrors: false, validateFormats: true, ownProperties: true, code: { source: true, optimize: true }, inlineRefs: false });
  addFormats(ajv, { mode: 'fast' });
  const validate = ajv.compile(schema);
  await fs.writeFile(`src/generated/validator-${i}.cjs`, standalone(ajv, validate));
  imports.push(`import v${i} from './validator-${i}.cjs';`);
  registry.push(`${JSON.stringify(`${entry.version}/${entry.model}`)}: v${i}`);
}
await fs.writeFile('src/generated/registry.ts', `${imports.join('\n')}\nexport const validators: Record<string, any> = {${registry.join(',\n')}};\nexport const supportedSchemas = Object.keys(validators);\n`);
await fs.writeFile('src/generated/form-schemas.ts', 'export const formSchemas: Record<string, unknown> = '+JSON.stringify(formSchemas)+';\nfor (const [key,value] of Object.entries(formSchemas)) if (key.startsWith("1.2.3/")) formSchemas[key.slice(6)] = value;\n');
const options = { bundle: true, mainFields: ['module', 'main'], target: ['chrome80','firefox78'], legalComments: 'eof', charset: 'utf8', logLevel: 'warning' };
const result = await build({ ...options, entryPoints: ['src/app/main.ts'], write: false, format: 'iife', minify: true, metafile: true });
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const style = await fs.readFile('src/ui/style.css', 'utf8');
const base64 = value => createHash('sha256').update(value).digest('base64');
const { version } = JSON.parse(await fs.readFile('package.json', 'utf8'));
let html = await fs.readFile('src/ui/shell.html', 'utf8');
html = html.replace('__APP_VERSION__', version);
html = html.replace('__SCRIPT_HASH__', base64(script)).replace('__STYLE_HASH__', base64(style)).replace('/* APP_STYLE */', () => style).replace('/* APP_SCRIPT */', () => script);
await fs.writeFile('dist/index.html', html);
await fs.writeFile('build/bundle-meta.json', JSON.stringify(result.metafile, null, 2) + '\n');
await build({ ...options, entryPoints: ['src/core/index.ts'], outfile: 'build/core.mjs', platform: 'node', format: 'esm', minify: false });
await fs.writeFile('build/build-manifest.json', JSON.stringify({ product: 'oscal-editor', version, node: process.version, schemaCount: manifest.schemas.length, files: { 'index.html': hash(html) }, runtimeBytes: Buffer.byteLength(html), target: options.target, schemaManifest: hash(await fs.readFile('schemas/manifest.json')) }, null, 2) + '\n');
console.log(`Build erfolgreich: dist/index.html (${Buffer.byteLength(html)} Bytes), ${manifest.schemas.length} Offline-Schemas.`);
