import { element } from '../components/dom';
let sequence = 0;
export function field(host: HTMLElement, label: string, value: string, hint = '', multiline = false): HTMLInputElement | HTMLTextAreaElement {
  const group = element('div','','field'), id = `input-${++sequence}`, caption = element('label',label);
  caption.htmlFor = id;
  const input = multiline ? element('textarea') : element('input'); input.id = id; input.value = value;
  if (input instanceof HTMLTextAreaElement) input.rows = 4; else { input.type = 'text'; input.autocomplete='off'; }
  group.append(caption,input);
  if (hint) { const note = element('p',hint,'field-hint'); note.id = `${id}-hint`; input.setAttribute('aria-describedby',note.id); group.append(note); }
  host.append(group); return input;
}
export function select(host: HTMLElement, label: string, options: Record<string,string>, value: string): HTMLSelectElement {
  const group = element('div','','field'), caption = element('label',label), input = element('select');
  input.id = `input-${++sequence}`; caption.htmlFor = input.id;
  for (const [key,text] of Object.entries(options)) { const option = element('option',text); option.value = key; input.append(option); }
  input.value = value; group.append(caption,input); host.append(group); return input;
}
export function choices(host: HTMLElement, legend: string, options: Record<string,string>, value: string, changed: (value:string) => void): HTMLFieldSetElement {
  const set = element('fieldset','','choices'), name = `choice-${++sequence}`; set.append(element('legend',legend));
  for (const [key,text] of Object.entries(options)) {
    const label = element('label','','choice'), input = element('input'); input.type = 'radio'; input.name = name; input.value = key; input.checked = key === value;
    input.addEventListener('change',() => changed(key)); label.append(input,element('span',text)); set.append(label);
  }
  host.append(set); return set;
}
