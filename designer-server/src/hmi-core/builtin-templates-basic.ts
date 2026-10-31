/** Built-in template components: basic elements (text, image, icon). */
import { QUALITY_BADGE, template } from './builtin-template';
import type { ComponentVersionRecord } from './types';

export const TEXT_BUILTIN: ComponentVersionRecord = template(
  'text',
  'Text',
  'basic',
  'Static or bound text label.',
  {
    props: {
      text: {
        type: 'string',
        default: 'Text',
        label: 'Text',
        bindable: true,
        translatable: true,
        group: 'content',
      },
      align: {
        type: 'enum',
        options: ['left', 'center', 'right'],
        default: 'left',
        label: 'Align',
        group: 'style',
      },
    },
    styleProps: {
      color: { type: 'color', default: 'inherit', label: 'Color' },
      fontSize: { type: 'length', default: '16px', label: 'Font size' },
      fontWeight: { type: 'string', default: '500', label: 'Weight' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 160,
      height: 32,
      minWidth: 8,
      minHeight: 8,
      resizable: true,
    },
    ai: {
      keywords: ['text', 'label', 'title', 'heading', 'chữ', 'nhãn', 'tiêu đề'],
      description: 'Single text line; bind "text" to show a tag value as text.',
    },
  },
  `<div class="t" fd-event="click" fd-class-center="props.align == 'center'" fd-class-right="props.align == 'right'">{{ props.text }}</div>${QUALITY_BADGE}`,
  `.t{width:100%;height:100%;display:flex;align-items:center;color:var(--fd-color,inherit);font-size:var(--fd-fontSize,16px);font-weight:var(--fd-fontWeight,500);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.t.center{justify-content:center}.t.right{justify-content:flex-end}`,
);

export const IMAGE_BUILTIN: ComponentVersionRecord = template(
  'image',
  'Image',
  'basic',
  'Image from a project asset or upload.',
  {
    props: {
      src: {
        type: 'string',
        default: '',
        label: 'Image',
        bindable: true,
        group: 'content',
      },
      alt: {
        type: 'string',
        default: '',
        label: 'Alternative text',
        translatable: true,
        group: 'content',
      },
      fit: {
        type: 'enum',
        options: ['contain', 'cover', 'fill'],
        default: 'contain',
        label: 'Fit',
        group: 'style',
      },
    },
    events: [{ name: 'click' }],
    size: {
      width: 200,
      height: 150,
      minWidth: 8,
      minHeight: 8,
      resizable: true,
    },
    ai: {
      keywords: ['image', 'ảnh', 'hình', 'picture', 'logo'],
      description: 'Image; src must be asset:<id> or an /uploads/ URL.',
    },
  },
  `<div class="im" fd-event="click"><img fd-if="props.src" src="{{ props.src }}" alt="{{ props.alt }}" fd-class-cover="props.fit == 'cover'" fd-class-fill="props.fit == 'fill'"/><div fd-if="!props.src" class="ph">IMG</div></div>`,
  `.im{width:100%;height:100%}.im img{width:100%;height:100%;object-fit:contain;display:block}.im img.cover{object-fit:cover}.im img.fill{object-fit:fill}
.ph{width:100%;height:100%;display:flex;align-items:center;justify-content:center;border:1px dashed #94a3b8;color:#94a3b8;font-size:12px}`,
);

export const ICON_BUILTIN: ComponentVersionRecord = template(
  'icon',
  'Icon',
  'basic',
  'Simple status icon.',
  {
    props: {
      name: {
        type: 'enum',
        options: ['info', 'warning', 'alarm', 'check', 'power'],
        default: 'info',
        label: 'Icon',
        group: 'content',
      },
    },
    styleProps: {
      color: { type: 'color', default: 'currentColor', label: 'Color' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 40,
      height: 40,
      minWidth: 12,
      minHeight: 12,
      resizable: true,
    },
    ai: {
      keywords: ['icon', 'biểu tượng', 'warning', 'alarm', 'info'],
      description: 'Icon from a small built-in set.',
    },
  },
  `<svg viewBox="0 0 24 24" class="ic" fd-event="click" role="img" aria-label="{{ props.name }}">
  <g fd-if="props.name == 'info'"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></g>
  <g fd-if="props.name == 'warning'"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></g>
  <g fd-if="props.name == 'alarm'"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></g>
  <g fd-if="props.name == 'check'"><path d="M20 6 9 17l-5-5"/></g>
  <g fd-if="props.name == 'power'"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></g>
</svg>`,
  `.ic{width:100%;height:100%;fill:none;stroke:var(--fd-color,currentColor);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}`,
);
