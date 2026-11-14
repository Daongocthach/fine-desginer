import { createDocument } from '../../hmi-core/document';
import type { DocNode, ScreenDocument } from '../../hmi-core/types';
import { extractPopupScreens, migratePopupEventHandler, popupMigrationId, remapPopupActionTargets } from './popup-widget-migration';

const popupId = 'd43a11bf-0000-4000-8000-000000000001';
const childId = 'd43a11bf-0000-4000-8000-000000000002';
const nestedId = 'd43a11bf-0000-4000-8000-000000000003';
function fixture(): ScreenDocument {
  const document = createDocument({ width: 1920, height: 1080 }, 'root');
  document.nodes.root.children = [popupId];
  document.nodes[popupId] = {
    id: popupId, name: 'Add workshop popup', type: 'container',
    variant: 'popup', layout: { mode: 'free' }, children: [childId],
    placement: { kind: 'free', x: 320, y: 180 },
    size: { width: { mode: 'fixed', value: 600 }, height: { mode: 'fixed', value: 400 } },
    style: { borderRadius: 16, background: '#123456', borderWidth: 2 },
    meta: { legacyType: 'POPUP', legacyConfig: { title: 'Workshop', closeOnBackdrop: false, backdropColor: '#0008', background: '#123456' } },
  } as unknown as DocNode;
  document.nodes[childId] = {
    id: childId, name: 'Save', type: 'component', component: { id: 'builtin:legacy.BUTTON', version: 1 },
    placement: { kind: 'free', x: 40, y: 50 },
    size: { width: { mode: 'fixed', value: 80 }, height: { mode: 'fixed', value: 30 } },
    props: { scriptAssetId: 'script-asset', scriptFunction: 'save' },
    actions: [{ id: 'action', event: 'click', type: 'openPopup', target: popupId, config: { tagMap: { source: 'target' } } }],
    meta: { legacyActions: [{ action: 'RUN_SCRIPT', config: { scriptId: 'script-asset', function: 'save' } }, { action: 'OPEN_POPUP', target: popupId }] },
  };
  return document;
}

describe('popup widget migration', () => {
  it('moves the whole tree and scripts, preserves style/ids/relative coordinates and remaps actions', () => {
    const document = fixture();
    const before = structuredClone(document);
    const plan = extractPopupScreens([{ id: 'main', document }]);
    expect(document).toEqual(before);
    expect(plan.sources[0].document.nodes.root.children).toEqual([]);
    expect(plan.sources[0].document.nodes[popupId]).toBeUndefined();
    const popup = plan.popups[0];
    expect(popup).toMatchObject({ name: 'Add workshop popup', width: 600, height: 400,
      config: { popup: { title: 'Workshop', closeOnBackdrop: false, backdropColor: '#0008', position: { x: 320, y: 180 } } } });
    expect(popup.document.nodes[popupId]).toMatchObject({ placement: { kind: 'free', x: 0, y: 0 }, style: before.nodes[popupId].style, meta: { legacyType: 'PANEL' } });
    expect(popup.document.nodes[popupId].variant).toBeUndefined();
    expect(popup.document.nodes[childId]).toMatchObject({ placement: { kind: 'free', x: 40, y: 50 }, props: before.nodes[childId].props, actions: [{ target: popup.id, config: { tagMap: { source: 'target' } } }] });
    expect(popup.document.nodes[childId].meta?.legacyActions).toEqual([{ action: 'RUN_SCRIPT', config: { scriptId: 'script-asset', function: 'save' } }, { action: 'OPEN_POPUP', target: popup.id }]);
  });

  it('is idempotent and gives deterministic UUIDs for dry-run/apply', () => {
    const first = extractPopupScreens([{ id: 'main', document: fixture() }]);
    const second = extractPopupScreens([...first.sources, ...first.popups.map(({ id, document }) => ({ id, document }))]);
    expect(second.popups).toEqual([]);
    expect(first.popups[0].id).toBe(popupMigrationId(`main:${popupId}`));
  });

  it('extracts nested popups separately and rewrites callers across screens and handlers', () => {
    const document = fixture();
    document.nodes[nestedId] = { ...structuredClone(document.nodes[popupId]), id: nestedId, children: [], name: 'Nested' };
    document.nodes[popupId].children!.push(nestedId);
    const other = createDocument({ width: 100, height: 100 }, 'other');
    other.nodes.other.actions = [{ id: 'open', event: 'click', type: 'openPopup', target: nestedId }];
    const plan = extractPopupScreens([{ id: 'main', document }, { id: 'other', document: other }]);
    expect(plan.popups).toHaveLength(2);
    expect(plan.popups[0].document.nodes[popupId].children).toEqual([childId]);
    expect(plan.sources[1].document.nodes.other.actions![0].target).toBe(plan.targets.get(nestedId));
    expect(remapPopupActionTargets({ action: 'OPEN_POPUP', target: popupId }, plan.targets).target).toBe(plan.popups[0].id);
    expect(remapPopupActionTargets({ action: 'NAVIGATE_SCREEN', target: popupId }, plan.targets).target).toBe(popupId);
  });

  it('maps invalid node ids consistently in hierarchy without mutating bindings', () => {
    const document = fixture();
    document.nodes.invalid = { ...document.nodes[childId], id: 'invalid', meta: { widgetId: 'invalid' } };
    delete document.nodes[childId];
    document.nodes[popupId].children = ['invalid'];
    const plan = extractPopupScreens([{ id: 'main', document }]);
    const id = popupMigrationId('main:node:invalid');
    expect(plan.popups[0].document.nodes[popupId].children).toEqual([id]);
    expect(plan.popups[0].document.nodes[id].id).toBe(id);
    expect(plan.popups[0].document.nodes[id].meta?.widgetId).toBe(id);
  });

  it('refuses cyclic or unresolved subtrees instead of dropping content', () => {
    const document = fixture();
    document.nodes[childId].children = [childId];
    expect(() => extractPopupScreens([{ id: 'main', document }])).toThrow('Cycle');
    document.nodes[childId].children = ['missing'];
    expect(() => extractPopupScreens([{ id: 'main', document }])).toThrow('Missing');
  });

  it('moves explicitly widget-owned handlers but keeps screen lifecycle handlers on their screen', () => {
    const plan = extractPopupScreens([{ id: 'main', document: fixture() }]);
    const owned = { screenId: 'main', action: 'RUN_SCRIPT', target: null,
      config: { widgetId: childId, scriptId: 'script-asset', function: 'save' } };
    expect(migratePopupEventHandler(owned, plan.popups, plan.targets)).toEqual({
      ...owned, screenId: plan.popups[0].id,
    });
    const screen = { screenId: 'main', action: 'OPEN_POPUP', target: popupId, config: {} };
    expect(migratePopupEventHandler(screen, plan.popups, plan.targets)).toEqual({
      ...screen, target: plan.popups[0].id,
    });
  });
});
