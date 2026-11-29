export const LIMITS = Object.freeze({
  fileBytes: 16 * 1024 * 1024,
  workspaceBytes: 32 * 1024 * 1024,
  files: 64,
  attachmentBytes: 16 * 1024 * 1024,
  attachmentsBytes: 64 * 1024 * 1024,
  attachments: 128,
  depth: 48,
  nodes: 300_000,
  tokens: 1_000_000,
  array: 12_000,
  string: 1024 * 1024,
  historyBytes: 32 * 1024 * 1024,
  historyEntries: 40,
  results: 200,
});

export class InputError extends Error {
  constructor(message: string, public pointer = '', public offset = 0) {
    super(message);
    this.name = 'InputError';
  }
}

export function checkFile(name: string, size: number): void {
  if (!/\.json$/i.test(name)) throw new InputError('Bitte eine JSON-Datei auswählen.');
  if (size > LIMITS.fileBytes) throw new InputError('Datei überschreitet 16 MiB. Import abgebrochen.');
}

export function wellFormedUnicode(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = value.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (c >= 0xdc00 && c <= 0xdfff) return false;
  }
  return true;
}

export type LinkKind = 'fragment' | 'local' | 'external' | 'blocked';
/** Classification only. The UI never opens or fetches these values. */
export function classifyLink(value: string): LinkKind {
  if (!value || /[\u0000-\u0020\u007f\\]/.test(value)) return 'blocked';
  if (value.startsWith('#')) return 'fragment';
  if (/^https?:\/\//i.test(value)) {
    try { const url = new URL(value); return url.username || url.password ? 'blocked' : 'external'; }
    catch { return 'blocked'; }
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(value) || value.startsWith('//') || value.startsWith('/')) return 'blocked';
  return 'local';
}

export function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
