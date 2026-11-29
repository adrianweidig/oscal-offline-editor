export const OSCAL_NAMESPACE = 'http://csrc.nist.gov/ns/oscal';

export function effectiveNamespace(value: unknown): string {
  const item = value && typeof value === 'object' && !Array.isArray(value) ? value as {ns?:unknown} : undefined;
  if(item && !Object.prototype.hasOwnProperty.call(item,'ns'))return OSCAL_NAMESPACE;
  return typeof item?.ns === 'string' ? item.ns : '';
}

export function isOscalName(value: unknown, ...names: string[]): boolean {
  const name = value && typeof value === 'object' && !Array.isArray(value) ? (value as {name?:unknown}).name : undefined;
  return effectiveNamespace(value) === OSCAL_NAMESPACE && typeof name === 'string' && names.includes(name);
}
