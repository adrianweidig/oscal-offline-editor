import fs from 'node:fs';
export const text = fs.readFileSync(new URL('./fixtures/catalog.json', import.meta.url), 'utf8');
export const fixture = () => JSON.parse(text);
export function open(State, raw = text) { const d = new State('catalog.json', raw); d.setReadOnly(false); return d; }
