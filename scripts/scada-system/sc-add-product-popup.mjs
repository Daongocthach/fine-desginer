#!/usr/bin/env node
/**
 * Add Product popup for SC Set 1 and SC Set 4 (project SCADA_SYSTEM).
 *  - uploads scripts/scada-system/sandcore-add-product.js as the project script "sandcore-add-product.js";
 *  - creates one Screen POPUP per set, containing the form at local coordinates;
 *  - removes the old hidden form from each PAGE and attaches OPEN_POPUP to addProductButton.
 * Idempotent: running it again updates the popup screens. HTTP only. Does not run automatically.
 * Run: node scripts/scada-system/sc-add-product-popup.mjs
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const SCRIPT_NAME = 'sandcore-add-product.js';
const PREFIX = 'addProductPopup';
const SCREENS = [
  { set: 1, name: 'SC Set 1', id: '8f2c5ca2-a5b6-43a4-81ea-1b60ff171558' },
  { set: 4, name: 'SC Set 4', id: 'a7032c45-89b1-487b-b8a8-39f6081ebee1' },
];
const Z = 900;
const C = {
  panel: 'rgb(8, 23, 33)',
  border: 'rgb(54, 83, 106)',
  accentBorder: 'rgb(40, 125, 150)',
  accentFill: 'linear-gradient(rgb(18, 55, 70), rgb(13, 41, 53))',
  text: 'rgb(238, 245, 248)',
  cyan: 'rgb(217, 248, 255)',
  muted: 'rgb(100, 119, 131)',
  error: 'rgb(248, 113, 113)',
  field: 'rgb(4, 14, 20)',
};
const MONO = '"IBM Plex Mono", Consolas, monospace';
const SANS = 'Inter, "Segoe UI", sans-serif';

async function login() {
  const creds = JSON.parse(await readFile(resolve(ROOT, '.local/test-designer.json'), 'utf8'));
  let token;
  const api = async (method, path, body) => {
    const res = await fetch(`${BASE}${path}`, {
      method, signal: AbortSignal.timeout(30000),
      headers: { origin: ORIGIN, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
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

async function uploadScript(api, projectId) {
  const source = await readFile(resolve(HERE, SCRIPT_NAME), 'utf8');
  const list = await api('GET', `/projects/${projectId}/code`);
  const old = (list.items ?? list).find(a => a.name === SCRIPT_NAME);
  if (!old) {
    await api('POST', `/projects/${projectId}/code`, { kind: 'SCRIPT', name: SCRIPT_NAME, source });
  } else if (old.source !== source) {
    await api('PATCH', `/projects/${projectId}/code/${old.id}`, { kind: 'SCRIPT', name: SCRIPT_NAME, source, revision: old.revision });
  }
  const list2 = await api('GET', `/projects/${projectId}/code`);
  const asset = (list2.items ?? list2).find(a => a.name === SCRIPT_NAME);
  assert(asset?.id, `script ${SCRIPT_NAME} not found after upload`);
  return asset.id;
}

const text = (name, value, x, y, width, height, fontSize, textColor, extra = {}) => ({
  name, type: 'TEXT', x, y, width, height,
  config: { text: value, fontFamily: SANS, fontSize, fontWeight: 400, color: textColor, ...extra },
});
const rect = (name, x, y, width, height, config) => ({ name, type: 'RECTANGLE', x, y, width, height, config });
const button = (name, value, x, y, width, height, config) => ({
  name, type: 'BUTTON', x, y, width, height,
  config: { text: value, radius: 2, fontSize: 12, fontWeight: 700, fontFamily: SANS, borderWidth: 1, borderStyle: 'solid', ...config },
});

/** Screen content uses local coordinates; screen config owns the modal backdrop. */
function popupParts(set, assetId) {
  const parts = [
    rect(`${PREFIX}Panel`, 660, 330, 600, 330, { background: C.panel, borderColor: C.border, borderWidth: 1, radius: 4 }),
    text(`${PREFIX}Eyebrow`, 'PRODUCT MASTER DATA', 692, 354, 536, 14, 10, C.accentBorder, { fontWeight: 700 }),
    text(`${PREFIX}Title`, `Add New Product (SC Set ${set})`, 692, 374, 536, 30, 20, C.text, { fontWeight: 700 }),
    text(`${PREFIX}Hint`, 'Enter a product code to add it to the product list of this set.', 692, 414, 536, 18, 13, C.muted),
    text(`${PREFIX}Label`, 'NEW PRODUCT CODE', 692, 446, 536, 14, 10, C.muted, { fontWeight: 700 }),
    { name: `${PREFIX}Input`, type: 'INPUT', x: 692, y: 466, width: 536, height: 44, config: {
      value: '', placeholder: 'e.g. A2512110', inputType: 'text', padding: 10, fontSize: 14, fontFamily: MONO,
      textColor: C.text, background: C.field, borderColor: C.border, borderWidth: 1, radius: 2,
    } },
    text(`${PREFIX}Error`, '', 692, 518, 536, 16, 12, C.error),
    button(`${PREFIX}Cancel`, 'Cancel', 964, 574, 120, 40, { textColor: C.muted, background: C.field, borderColor: C.border }),
    button(`${PREFIX}Confirm`, 'Add Product', 1096, 574, 132, 40, { textColor: C.cyan, background: C.accentFill, borderColor: C.accentBorder }),
  ];
  const actions = {
    [`${PREFIX}Cancel`]: [{ event: 'CLICK', action: 'CLOSE_POPUP', config: {} }],
    [`${PREFIX}Input`]: [{ event: 'LOAD', action: 'RUN_SCRIPT', config: { assetId, function: 'resetAddProduct' } }],
    [`${PREFIX}Confirm`]: [{ event: 'CLICK', action: 'RUN_SCRIPT', config: { assetId, function: `confirmAddProduct${set}` } }],
  };
  return parts.map((p, i) => ({
    id: randomUUID(), name: p.name, type: p.type, parentWidgetId: null, x: p.x - 660, y: p.y - 330, width: p.width, height: p.height,
    rotation: 0, zIndex: Z + i, visible: true, locked: false, config: p.config, bindings: [],
    actions: (actions[p.name] ?? []).map((a, sortOrder) => ({ id: randomUUID(), ...a, sortOrder })),
  }));
}

async function applyScreen(api, screen, assetId) {
  const popupName = `AddProductDialog${screen.set}`;
  const list = await api('GET', `/screens?projectId=${PROJECT}`);
  let popupScreen = (list.items ?? list).find(item => item.name === popupName);
  const popupConfig = { title: `Add New Product (SC Set ${screen.set})`, closeOnBackdrop: true, backdropColor: 'rgba(0,0,0,0.5)', position: { x: 660, y: 330 } };
  const metadata = { type: 'POPUP', width: 600, height: 330, background: 'transparent', config: { popup: popupConfig } };
  if (popupScreen) popupScreen = await api('PATCH', `/screens/${popupScreen.id}`, metadata);
  else popupScreen = await api('POST', '/screens', { projectId: PROJECT, name: popupName, ...metadata });
  await api('PUT', `/screens/${popupScreen.id}/design`, { expectedVersion: popupScreen.designVersion, widgets: popupParts(screen.set, assetId).map(toDesignWidget) });
  const rows = await api('GET', `/widgets?screenId=${screen.id}`);
  const current = rows.items ?? rows;
  const openButton = current.find(w => w.name === 'addProductButton');
  assert(openButton, `${screen.name}: missing addProductButton`);

  const kept = current.filter(w => !w.name.startsWith(PREFIX)).map(w => {
    if (w.id !== openButton.id) return w;
    return { ...w, actions: [
      { event: 'CLICK', action: 'OPEN_POPUP', target: popupScreen.id, config: {}, sortOrder: 0 },
      { event: 'LOAD', action: 'RUN_SCRIPT', config: { assetId, function: `watchAddedProducts${screen.set}` }, sortOrder: 0 },
    ] };
  });
  const widgets = kept;
  const doc = await api('GET', `/screens/${screen.id}`);
  await api('PUT', `/screens/${screen.id}/design`, { expectedVersion: doc.designVersion, widgets: widgets.map(toDesignWidget) });

  const rowsAfter = await api('GET', `/widgets?screenId=${screen.id}`);
  const after = rowsAfter.items ?? rowsAfter;
  const popup = after.filter(w => w.name.startsWith(PREFIX));
  assert.equal(popup.length, 0, `${screen.name}: old inline popup content remains`);
  const saved = after.find(w => w.name === 'addProductButton');
  assert(saved?.actions?.some(action => action.action === 'OPEN_POPUP' && action.target === popupScreen.id), `${screen.name}: button action not saved`);
  return { screen: screen.name, popupScreenId: popupScreen.id, status: 'updated' };
}

async function main() {
  const api = await login();
  const assetId = await uploadScript(api, PROJECT);
  const report = [{ step: 'script', assetId }];
  for (const screen of SCREENS) report.push(await applyScreen(api, screen, assetId));
  console.table(report);
}

main().catch(err => { console.error(err); process.exit(1); });
