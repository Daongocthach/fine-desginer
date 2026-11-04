#!/usr/bin/env node
/** Shared frame migration. HTTP only. Run with --publish to migrate and publish. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const PROJECT = 'ca5f4f6e-1122-420c-b82f-d21f9943df1a';
export const CONTENT_NAMES = ['plant', 'workshop_8', 'workshop_9', 'battery',
  'aluminium_casting', 'set_1', 'set_2', 'set_3', 'set_4', 'set_5', 'sandcore', 'security'];
const fields = ['x', 'y', 'width', 'height', 'rotation', 'zIndex'];
export const position = w => Object.fromEntries(fields.map(k => [k, w.position?.[k] ?? w[k]]));

export function sidebarIds(widgets) {
  const roots = widgets.filter(w => /sidebar/i.test(w.name) && position(w).x === 0 &&
    position(w).width <= 270 && position(w).height >= 900);
  const ids = new Set(roots.map(w => w.id));
  for (let i = 0; i < widgets.length; i++)
    for (const w of widgets) if (ids.has(w.parentWidgetId)) ids.add(w.id);
  // Older designs can contain ungrouped sidebar ornaments.
  for (const w of widgets) if (position(w).x < 250 && position(w).width <= 250) ids.add(w.id);
  return ids;
}

export function designWidget(w) {
  return {
    id: w.id, name: w.name, type: w.type, parentWidgetId: w.parentWidgetId ?? null,
    position: position(w), visible: w.visible, locked: w.locked, config: w.config ?? {},
    bindings: (w.bindings ?? []).map(b => ({
      id: b.id, tagId: b.tagId, property: b.property, bindingType: b.bindingType,
      transform: b.transform, expression: b.expression,
    })),
    actions: (w.actions ?? []).map(a => ({
      id: a.id, event: a.event, action: a.action, target: a.target ?? undefined,
      config: a.config ?? {}, sortOrder: a.sortOrder,
    })),
  };
}

export async function readScreen(api, id) {
  const screen = await api('GET', `/screens/${id}`);
  const rows = await api('GET', `/widgets?screenId=${id}`);
  screen.widgets = rows.items ?? rows;
  return screen;
}

export function assertFrame(screen, ids) {
  assert.equal(screen.width, 1920);
  assert.equal(screen.height, 1080);
  for (const name of CONTENT_NAMES) {
    const nav = screen.widgets.filter(w => w.type === 'NAVIGATION_BUTTON' && w.config.targetScreenId === ids[name]);
    assert.equal(nav.length, 1, `Frame must have exactly one nav for ${name}`);
    assert(nav[0].actions.some(a => a.event === 'CLICK' && a.action === 'NAVIGATE_SCREEN' && a.target === ids[name]));
  }
  assert.equal(screen.widgets.filter(w => w.actions.some(a => a.event === 'CLICK' && a.action === 'LOGOUT')).length, 1);
  assert(screen.widgets.some(w => w.name === 'User Name' && w.config.textSource === 'viewer'));
  assert(screen.widgets.some(w => w.name === 'User Role Badge' && w.config.textSource === 'viewerRole'));
}

export async function ensureSidebarFrame(api, screens) {
  const ids = Object.fromEntries(screens.map(s => [s.name, s.id]));
  let frame = screens.find(s => s.name === 'frame_sidebar');
  if (!frame) {
    const template = await readScreen(api, ids.aluminium_casting);
    const selected = sidebarIds(template.widgets);
    const sidebar = template.widgets.filter(w => selected.has(w.id) && !/active indicator/i.test(w.name));
    assert(sidebar.length > 20, 'Missing full sidebar source');
    // New IDs avoid moving IDs still owned by the original screens.
    const remap = new Map(sidebar.map(w => [w.id, randomUUID()]));
    const widgets = sidebar.map(w => {
      const copy = designWidget(w);
      copy.id = remap.get(w.id);
      copy.parentWidgetId = remap.get(w.parentWidgetId) ?? null;
      copy.bindings = copy.bindings.map(({ id: _id, ...b }) => b);
      copy.actions = copy.actions.map(({ id: _id, ...a }) => a);
      if (copy.type === 'NAVIGATION_BUTTON') {
        copy.config = { ...copy.config, active: false, textColor: '#94a3b8', background: 'transparent' };
      }
      return copy;
    });
    assertFrame({ width: 1920, height: 1080, widgets }, ids);
    frame = await api('POST', '/screens', { projectId: PROJECT, name: 'frame_sidebar',
      width: 1920, height: 1080, background: template.background, config: {} });
    await api('PUT', `/screens/${frame.id}/design`, {
      expectedVersion: frame.designVersion, widgets,
    });
  }
  frame = await readScreen(api, frame.id);
  assertFrame(frame, ids);
  return frame;
}

export async function loginApi() {
  const creds = JSON.parse(await readFile(new URL('../../.local/test-designer.json', import.meta.url), 'utf8'));
  let token;
  const api = async (method, path, body) => {
    const res = await fetch(`http://localhost:3000/api${path}`, {
      method, signal: AbortSignal.timeout(30000),
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${JSON.stringify(payload.message ?? payload.error)}`);
    return payload.data ?? payload;
  };
  token = (await api('POST', '/auth/login', creds)).accessToken;
  assert(token, 'Missing access token');
  return api;
}

async function main() {
  assert.deepEqual(process.argv.slice(2), ['--publish'], 'Run with --publish');
  const api = await loginApi();
  const listing = await api('GET', `/screens?projectId=${PROJECT}`);
  const screens = [];
  for (const item of listing.items ?? listing) screens.push(await readScreen(api, item.id));
  // Retain the complete API snapshot locally, without credentials, before any writes.
  await writeFile('/tmp/scada-sidebar-before.json', JSON.stringify(screens, null, 2));
  const frame = await ensureSidebarFrame(api, screens);
  const report = [];
  for (const name of CONTENT_NAMES) {
    const before = screens.find(s => s.name === name);
    assert(before, `Missing ${name}`);
    const selected = sidebarIds(before.widgets);
    const content = before.widgets.filter(w => !selected.has(w.id)).map(designWidget);
    const current = await api('GET', `/screens/${before.id}`);
    assert.equal(current.designVersion, before.designVersion, `${name}: concurrent edit`);
    await api('PUT', `/screens/${before.id}/design`, {
      expectedVersion: before.designVersion,
      screen: { config: { ...before.config, masterScreenId: frame.id } }, widgets: content,
    });
    const after = await readScreen(api, before.id);
    assert.equal(after.config.masterScreenId, frame.id);
    assert.equal(sidebarIds(after.widgets).size, 0);
    assert.deepEqual(after.widgets.map(designWidget).sort(byId), content.sort(byId), `${name}: content changed`);
    report.push({ screen: name, before: before.widgets.length, after: after.widgets.length, contentUnchanged: true });
  }
  const login = screens.find(s => s.name === 'login');
  assert.deepEqual(await readScreen(api, login.id), login, 'Login changed');
  // Re-GET every screen after the complete migration, including the frame and login.
  const finalListing = await api('GET', `/screens?projectId=${PROJECT}`);
  for (const item of finalListing.items ?? finalListing) {
    const final = await readScreen(api, item.id);
    if (item.id === frame.id) assertFrame(final, Object.fromEntries(screens.map(s => [s.name, s.id])));
    else {
      const before = screens.find(s => s.id === item.id);
      const content = before.widgets.filter(w => !sidebarIds(before.widgets).has(w.id));
      assert.deepEqual(final.widgets.map(designWidget).sort(byId),
        (item.id === login.id ? before.widgets : content).map(designWidget).sort(byId));
    }
  }
  report.push({ screen: 'login', before: login.widgets.length, after: login.widgets.length, contentUnchanged: true });
  report.push({ screen: 'frame_sidebar', before: 0, after: frame.widgets.length, contentUnchanged: true });
  console.table(report);
  const release = await api('POST', `/projects/${PROJECT}/publish`, {});
  const releaseId = release.release?.id ?? release.id;
  assert(releaseId, 'Publish response missing release id');
  let ready;
  for (let attempt = 0; attempt < 120; attempt++) {
    const result = await api('GET', `/projects/${PROJECT}/releases/${releaseId}`);
    if (result.status === 'READY') { ready = result; break; }
    assert(!['FAILED', 'ERROR'].includes(result.status), `Release ${result.status}`);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert(ready, 'Release did not become READY');
  await writeFile('/tmp/scada-sidebar-report.json', JSON.stringify({ frameId: frame.id, releaseId, status: ready.status, report }, null, 2));
  console.log(`Release ${releaseId}: ${ready.status}`);
}
const byId = (a, b) => a.id.localeCompare(b.id);
if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
