#!/usr/bin/env node
/**
 * SCADA_SYSTEM: one master screen "Layout - Main" whose left menu is a NAV_MENU
 * widget, replacing the three hand-drawn layouts (Workshop, Aluminium, Sandcore)
 * and the highlight overlays every page draws on the sidebar.
 *
 *   node scripts/scada-system/nav-menu-master.mjs          # create/refresh the draft master only
 *   node scripts/scada-system/nav-menu-master.mjs --apply  # also point the pages at it and drop their overlays
 *
 * HTTP only (documents stay in sync). Old layouts are kept.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { designWidget, loginApi, position, readScreen } from './master-sidebar.mjs';

const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const MASTER_NAME = 'Layout - Main';
const SOURCE_LAYOUT = 'Layout - Workshop';
const OLD_LAYOUTS = ['Layout - Workshop', 'Layout - Aluminium', 'Layout - Sandcore'];
/** Sidebar band whose widgets are the old hand-drawn menu (logo above, user/status block below). */
const MENU_BAND = { maxX: 252, top: 85, bottom: 872 };

const inMenuBand = (w) => {
  const p = position(w);
  return p.x < MENU_BAND.maxX && p.y >= MENU_BAND.top && p.y + p.height <= MENU_BAND.bottom;
};

function menuItems(ids) {
  const set = (n, screen, extra = {}) => ({
    id: `set-${screen}`,
    label: `Set ${n}`,
    marker: String(n),
    targetScreenId: ids[screen],
    ...extra,
  });
  const soon = (id, label, icon, extra = {}) => ({ id, label, icon, tag: 'SOON', disabled: true, ...extra });
  return [
    { id: 'plant', label: 'Plant', icon: 'layout-dashboard', targetScreenId: ids['Plant'] },
    { id: 'workshop-8', label: 'Workshop 8', icon: 'factory', targetScreenId: ids['Workshop 8'] },
    {
      id: 'workshop-9',
      label: 'Workshop 9',
      icon: 'factory',
      targetScreenId: ids['Workshop 9'],
      expand: 'always',
      children: [
        {
          id: 'aluminium',
          label: 'Aluminium Casting',
          icon: 'boxes',
          targetScreenId: ids['Aluminium Casting'],
          childrenDisplay: 'section',
          children: [
            set(1, 'AC Set 1', { dividerBefore: true }),
            set(2, 'AC Set 2'),
            set(3, 'AC Set 3'),
            set(4, 'AC Set 4'),
            set(5, 'AC Set 5'),
            soon('ac-alarm', 'Alarm', 'triangle-alert', { dividerBefore: true }),
            soon('ac-trend', 'Trend', 'chart-column'),
            soon('ac-history', 'History', 'history'),
          ],
        },
        {
          id: 'sandcore',
          label: 'Sandcore',
          icon: 'boxes',
          targetScreenId: ids['Sandcore'],
          childrenDisplay: 'section',
          children: [
            set(1, 'SC Set 1', { dividerBefore: true }),
            set(2, 'SC Set 2'),
            set(3, 'SC Set 3'),
            set(4, 'SC Set 4'),
          ],
        },
      ],
    },
    { id: 'security', label: 'Security', icon: 'shield-check', targetScreenId: ids['Security'], dividerBefore: true },
  ];
}

/** Pages that use the master: every page drawn on one of the old layouts. */
export const PAGE_NAMES = [
  'Plant', 'Workshop 8', 'Workshop 9', 'Security', 'Aluminium Casting',
  'AC Set 1', 'AC Set 2', 'AC Set 3', 'AC Set 4', 'AC Set 5',
  'Sandcore', 'SC Set 1', 'SC Set 2', 'SC Set 3', 'SC Set 4',
];

function masterWidgets(source, ids) {
  const kept = source.widgets.filter((w) => !inMenuBand(w));
  const remap = new Map(kept.map((w) => [w.id, randomUUID()]));
  const widgets = kept.map((w) => {
    const copy = designWidget(w);
    copy.id = remap.get(w.id);
    copy.parentWidgetId = remap.get(w.parentWidgetId) ?? null;
    copy.bindings = copy.bindings.map(({ id: _id, ...b }) => b);
    copy.actions = copy.actions.map(({ id: _id, ...a }) => a);
    return copy;
  });
  const top = Math.max(0, ...widgets.map((w) => w.position.zIndex ?? 0));
  widgets.push({
    id: randomUUID(),
    name: 'Main menu',
    type: 'NAV_MENU',
    parentWidgetId: null,
    position: { x: 16, y: 93, width: 219, height: MENU_BAND.bottom - 93 - 2, rotation: 0, zIndex: top + 1 },
    visible: true,
    locked: false,
    config: {
      items: menuItems(ids),
      itemGap: 5,
      dividerSpacing: 12,
      fontFamily: '"Segoe UI", Arial, sans-serif',
      background: 'transparent',
      previewScreenId: ids['AC Set 1'],
    },
    bindings: [],
    actions: [],
  });
  return widgets;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const api = await loginApi();
  const listing = await api('GET', `/screens?projectId=${PROJECT}`);
  const screens = listing.items ?? listing;
  const ids = Object.fromEntries(screens.map((s) => [s.name, s.id]));
  for (const name of [...PAGE_NAMES, SOURCE_LAYOUT]) assert(ids[name], `Missing screen ${name}`);

  const source = await readScreen(api, ids[SOURCE_LAYOUT]);
  const widgets = masterWidgets(source, ids);
  let master = screens.find((s) => s.name === MASTER_NAME);
  if (!master) {
    master = await api('POST', '/screens', {
      projectId: PROJECT, name: MASTER_NAME, width: source.width, height: source.height,
      background: source.background ?? undefined, config: source.config ?? {},
    });
  }
  const current = await api('GET', `/screens/${master.id}`);
  await api('PUT', `/screens/${master.id}/design`, { expectedVersion: current.designVersion, widgets });
  const saved = await readScreen(api, master.id);
  assert.equal(saved.widgets.filter((w) => w.type === 'NAV_MENU').length, 1, 'Master must hold one NAV_MENU');
  const report = { master: { id: master.id, widgets: saved.widgets.length }, pages: [] };

  if (apply) {
    for (const name of PAGE_NAMES) {
      const before = await readScreen(api, ids[name]);
      const layout = before.config?.masterScreenId;
      assert(OLD_LAYOUTS.some((n) => ids[n] === layout), `${name}: unexpected master ${layout}`);
      const content = before.widgets.filter((w) => !inMenuBand(w));
      const dropped = before.widgets.length - content.length;
      await api('PUT', `/screens/${before.id}/design`, {
        expectedVersion: before.designVersion,
        widgets: content.map(designWidget),
      });
      await api('PATCH', `/screens/${before.id}`, { config: { ...(before.config ?? {}), masterScreenId: master.id } });
      report.pages.push({ name, before: before.widgets.length, dropped });
    }
  }
  console.log(JSON.stringify(report, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
