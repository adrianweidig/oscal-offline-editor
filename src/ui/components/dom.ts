export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function button(text: string, action: () => void, className = ''): HTMLButtonElement {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
export function clear(node: HTMLElement): void { while (node.firstChild) node.removeChild(node.firstChild); }
export function byId<T extends HTMLElement>(id: string): T { return document.getElementById(id) as T; }
