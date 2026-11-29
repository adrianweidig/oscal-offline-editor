import type { DocumentState } from '../../core/changes/state';
import { tokenText, childPointer } from '../../core/json/document';
import { labelFor } from '../i18n/de';
import { element, button } from '../components/dom';

export function renderFields(host: HTMLElement, state: DocumentState, pointer: string, navigate: (path: string) => void, changed: () => void, report: (error: unknown) => void, draft: (value: boolean) => void): void {
  const node = state.current.nodes.get(pointer);
  if (!node) { host.append(element('p', 'Dieses Feld fehlt. Wählen Sie den übergeordneten Bereich.')); return; }
  const children = node.type === 'object'
    ? (node.children ?? []).map(p => ({ key: String(p.children![0].value), node: p.children![1], path: childPointer(pointer, String(p.children![0].value)) }))
    : node.type === 'array' ? (node.children ?? []).map((n, i) => ({ key: String(i), node: n, path: childPointer(pointer, i) }))
    : [{ key: pointer.split('/').pop() || 'Wert', node, path: pointer }];
  const form = element('form');
  form.className = 'field-form';
  const edits: { path: string; input: HTMLTextAreaElement; type: string; initial: string }[] = [];
  for (const item of children.slice(0, 80)) {
    const group = element('div', '', 'field');
    if (item.node.type === 'object' || item.node.type === 'array') {
      const count = item.node.children?.length ?? 0;
      group.append(button(`${labelFor(item.key)} → ${count} Einträge`, () => navigate(item.path), 'section-link'));
    } else {
      const label = element('label', labelFor(item.key));
      const input = element('textarea');
      input.id = `field-${edits.length}`;
      label.htmlFor = input.id;
      input.value = item.node.type === 'string' ? String(item.node.value) : tokenText(state.current, item.path);
      input.rows = Math.min(7, Math.max(2, Math.ceil(input.value.length / 95)));
      input.spellcheck = false;
      input.readOnly = state.readOnly || item.key === 'oscal-version';
      input.dataset.pointer = item.path;
      const path = element('code', item.path, 'field-path');
      path.id = `${input.id}-path`;
      input.setAttribute('aria-describedby', path.id);
      edits.push({ path: item.path, input, type: item.node.type, initial: input.value });
      input.addEventListener('input', () => draft(edits.some(e => e.input.value !== e.initial)));
      group.append(label, input, path);
    }
    form.append(group);
  }
  if (children.length > 80) form.append(element('p', 'Die ersten 80 Felder werden angezeigt. Weitere Einträge sind über den Dokumentbaum und die Suche erreichbar.'));
  if (edits.length) {
    const submit = element('button', 'Felder übernehmen', 'primary');
    submit.type = 'submit'; submit.disabled = state.readOnly;
    form.append(submit);
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      // One transaction: stage all edits in a separate state before committing.
      const staged = new (state.constructor as typeof DocumentState)(state.name, state.current.text);
      staged.setReadOnly(false);
      for (const edit of edits) if (edit.input.value !== edit.initial) {
        const token = edit.type === 'string' ? JSON.stringify(edit.input.value) : edit.input.value;
        staged.replaceScalarToken(edit.path, token);
      }
      state.applyText(staged.current.text, 'Formularfelder übernommen');
      draft(false); changed();
    } catch (error) { report(error); }
  });
  host.append(form);
}
