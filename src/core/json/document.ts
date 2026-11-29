import { createScanner, SyntaxKind, parseTree, type Node, type ParseError } from 'jsonc-parser';
import { isSafeNumber } from 'lossless-json';
import { InputError, LIMITS, wellFormedUnicode } from '../security/limits';

export const escapePointer = (part: string | number): string => String(part).replace(/~/g, '~0').replace(/\//g, '~1');
export const childPointer = (parent: string, part: string | number): string => `${parent}/${escapePointer(part)}`;
export interface Entry { pointer: string; key: string; node: Node; depth: number }
export interface ParsedDocument {
  text: string;
  tree: Node;
  value: Record<string, unknown>;
  entries: Entry[];
  nodes: Map<string, Node>;
  unsafeNumbers: string[];
}

/** Flat lexical preflight bounds work before the recursive library parser. */
export function parseDocument(text: string): ParsedDocument {
  if (text.length > LIMITS.fileBytes || new TextEncoder().encode(text).length > LIMITS.fileBytes)
    throw new InputError('Datei überschreitet 16 MiB.');
  const scanner = createScanner(text, false);
  const containers: SyntaxKind[] = [];
  let count = 0;
  for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
    const offset = scanner.getTokenOffset();
    if (++count > LIMITS.tokens) throw new InputError('Zu viele JSON-Tokens.', '', offset);
    if (scanner.getTokenError()) throw new InputError('Ungültiges JSON-Zeichen oder Escape.', '', offset);
    if (token === SyntaxKind.LineCommentTrivia || token === SyntaxKind.BlockCommentTrivia)
      throw new InputError('Kommentare sind in JSON nicht zulässig.', '', offset);
    if (token === SyntaxKind.OpenBraceToken || token === SyntaxKind.OpenBracketToken) {
      containers.push(token);
      if (containers.length > LIMITS.depth) throw new InputError('Maximale Verschachtelung (48) überschritten.', '', offset);
    } else if (token === SyntaxKind.CloseBraceToken || token === SyntaxKind.CloseBracketToken) {
      const expected = token === SyntaxKind.CloseBraceToken ? SyntaxKind.OpenBraceToken : SyntaxKind.OpenBracketToken;
      if (containers.pop() !== expected) throw new InputError('JSON-Klammern passen nicht zusammen.', '', offset);
    }
    if (token === SyntaxKind.StringLiteral) {
      const value = scanner.getTokenValue();
      if (value.length > LIMITS.string) throw new InputError('Ein Textfeld überschreitet 1 MiB Zeichen.', '', offset);
      if (!wellFormedUnicode(value)) throw new InputError('Nicht zusammengehörige Unicode-Surrogate.', '', offset);
    }
    if (token === SyntaxKind.NumericLiteral && scanner.getTokenLength() > 128)
      throw new InputError('Zahlendarstellung ist länger als 128 Zeichen.', '', offset);
  }
  const errors: ParseError[] = [];
  const tree = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
  if (!tree || errors.length) throw new InputError('JSON-Syntaxfehler. Arbeitskopie wurde nicht übernommen.', '', errors[0]?.offset ?? 0);
  if (tree.type !== 'object') throw new InputError('Ein OSCAL-Dokument benötigt ein JSON-Objekt als Wurzel.');
  const entries: Entry[] = [];
  const nodes = new Map<string, Node>();
  const unsafeNumbers: string[] = [];
  function walk(node: Node, pointer: string, key: string, level: number): void {
    if (entries.length >= LIMITS.nodes) throw new InputError('Zu viele JSON-Knoten.', pointer);
    entries.push({ pointer, key, node, depth: level });
    nodes.set(pointer, node);
    if (node.type === 'object') {
      const names = new Set<string>();
      for (const property of node.children ?? []) {
        const name = String(property.children![0].value);
        const path = childPointer(pointer, name);
        if (names.has(name)) throw new InputError('Doppelter JSON-Schlüssel. Import ist mehrdeutig.', path, property.offset);
        if (name === '__proto__' || name === 'constructor' || name === 'prototype')
          throw new InputError('Reservierter Objektschlüssel ist nicht sicher bearbeitbar.', path, property.offset);
        names.add(name);
        walk(property.children![1], path, name, level + 1);
      }
    } else if (node.type === 'array') {
      if ((node.children?.length ?? 0) > LIMITS.array) throw new InputError('Array überschreitet 12.000 Einträge.', pointer);
      node.children?.forEach((child, index) => walk(child, childPointer(pointer, index), String(index), level + 1));
    } else if (node.type === 'number' && !isSafeNumber(text.slice(node.offset, node.offset + node.length))) unsafeNumbers.push(pointer);
  }
  walk(tree, '', 'Dokument', 0);
  // Only after syntax, duplicate-key, key-safety and complexity checks.
  const value = JSON.parse(text) as Record<string, unknown>;
  return { text, tree, value, entries, nodes, unsafeNumbers };
}

export function tokenText(doc: ParsedDocument, pointer: string): string {
  const node = doc.nodes.get(pointer);
  if (!node) throw new InputError('JSON-Pfad existiert nicht.', pointer);
  return doc.text.slice(node.offset, node.offset + node.length);
}

export function searchEntries(doc: ParsedDocument, query: string, kind = 'all'): Entry[] {
  const needle = query.toLocaleLowerCase('de');
  return doc.entries.filter(entry => {
    if (kind !== 'all' && !entry.pointer.split('/').includes(kind)) return false;
    const value = entry.node.type === 'number' ? tokenText(doc, entry.pointer) : entry.node.value ?? '';
    return !needle || `${entry.pointer} ${value}`.toLocaleLowerCase('de').includes(needle);
  });
}
