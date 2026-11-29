import { supportedSchemas } from '../../generated/registry';
import type { ParsedDocument } from '../json/document';

export const MODEL_LABELS: Record<string, string> = {
  catalog: 'Katalog', profile: 'Profil', 'component-definition': 'Komponentendefinition',
  'system-security-plan': 'Systemsicherheitsplan', 'assessment-plan': 'Prüfplan',
  'assessment-results': 'Prüfergebnisse', 'plan-of-action-and-milestones': 'Maßnahmenplan',
  'mapping-collection': 'Kontrollzuordnungen',
};
export interface Detection { model: string; version: string; supported: boolean; label: string }
export function detect(doc: ParsedDocument): Detection {
  const roots = Object.keys(doc.value).filter(key => Object.prototype.hasOwnProperty.call(MODEL_LABELS, key));
  const model = roots.length === 1 ? roots[0] : '';
  const versionNode = doc.nodes.get(`/${model}/metadata/oscal-version`);
  const version = versionNode?.type === 'string' ? String(versionNode.value) : '';
  return { model, version, supported: roots.length === 1 && supportedSchemas.includes(`${version}/${model}`), label: MODEL_LABELS[model] ?? 'Unbekanntes JSON-Dokument' };
}
