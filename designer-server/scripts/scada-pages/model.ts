import { randomUUID } from 'node:crypto';
import type { ScreenDesignWidgetDto } from '../../src/modules/screens/dto/save-screen-design.dto';
export const PROJECT_ID = 'f4dc8e24-bb33-4301-9db8-94c955973410';
export const VIEWPORT = { width: 1920, height: 1080 };
export const PAGES = [
  { route: '/workshops/workshop-9', name: 'Workshop 9', layout: 'Workshop' },
  {
    route: '/projects/aluminium-casting',
    name: 'Aluminium Casting',
    layout: 'Aluminium',
  },
  ...Array.from({ length: 5 }, (_, i) => ({
    route: `/projects/aluminium-casting/set-${i + 1}`,
    name: `AC Set ${i + 1}`,
    layout: 'Aluminium',
  })),
  { route: '/projects/sandcore', name: 'Sandcore', layout: 'Sandcore' },
  ...Array.from({ length: 4 }, (_, i) => ({
    route: `/projects/sandcore/set-${i + 1}`,
    name: `SC Set ${i + 1}`,
    layout: 'Sandcore',
  })),
];
export function navigation(target: string) {
  return {
    id: randomUUID(),
    event: 'CLICK',
    action: 'NAVIGATE_SCREEN',
    target,
    config: {},
    sortOrder: 0,
  };
}
export function legacyWidgets(widgets: ScreenDesignWidgetDto[]) {
  return widgets.map((widget, zIndex) => ({
    ...widget,
    id: randomUUID(),
    parentWidgetId: null,
    ...widget.position,
    rotation: 0,
    zIndex,
  }));
}
export function countsOf(widgets: { type: string }[]) {
  return widgets.reduce<Record<string, number>>((counts, widget) => {
    counts[widget.type] = (counts[widget.type] ?? 0) + 1;
    return counts;
  }, {});
}
