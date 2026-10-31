import type { ComponentManifest, ComponentVersionRecord } from './types';

const QUALITY_CSS = `
:host{position:relative;width:100%;height:100%;display:block;font-family:inherit}
.fd-q{position:absolute;top:2px;right:2px;width:8px;height:8px;border-radius:9999px;display:none}
.fd-q.bad,.fd-q.missing,.fd-q.disconnected{display:block;background:#ef4444}
.fd-q.stale,.fd-q.uncertain{display:block;background:#f59e0b}
`;
export const QUALITY_BADGE = `<span class="fd-q" fd-class-bad="quality.any == 'bad'" fd-class-missing="quality.any == 'missing'" fd-class-disconnected="quality.any == 'disconnected'" fd-class-stale="quality.any == 'stale'" fd-class-uncertain="quality.any == 'uncertain'" title="{{ quality.any }}"></span>`;
export function template(
  key: string,
  name: string,
  category: string,
  description: string,
  manifest: ComponentManifest,
  markup: string,
  css: string,
): ComponentVersionRecord {
  return {
    definitionId: `builtin:${key}`,
    version: 1,
    status: 'PUBLISHED',
    key,
    name,
    category,
    description,
    source: {
      kind: 'template',
      manifest,
      template: markup.trim(),
      css: `${QUALITY_CSS}${css}`,
    },
  };
}
