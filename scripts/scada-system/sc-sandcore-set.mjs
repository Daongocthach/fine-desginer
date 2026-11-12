#!/usr/bin/env node
/**
 * Live header and mold of the SC Set 1..4 screens (Sandcore, project SCADA_SYSTEM):
 *  - uploads ./sandcore-set.js; the set number of each screen runs loadSandcoreSet({ setno }) on LOAD;
 *  - the widgets it writes get unique names: scConnText / scConnIcon (connection label and wifi-off icon),
 *    scMcStatus / scMcStatusText (machine badge, text centred on it), scSetEdge (left edge of the set panel);
 *  - session variables sET1Mold..sET4Mold (STRING) hold the installed mold; the INSTALLED MOLD value of each
 *    "SC Set N – 1/2 khối" layout shows {{mold | fallback:"---"}};
 *  - every temperature text of those layouts shows one decimal: {{value | fixed:1 | fallback:"--"}}.
 *
 * Node >= 22. HTTP only, idempotent. Run: node scripts/scada-system/sc-sandcore-set.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const MASTER = '12d03235-8db3-423c-a346-8c41a1edebca'; // Layout - Main
const SCRIPT_NAME = 'sandcore-set.js';
const SETS = [
  { setno: 1, id: '8f2c5ca2-a5b6-43a4-81ea-1b60ff171558' },
  { setno: 2, id: '9d955ee7-0b1c-47d4-974d-824028917645' },
  { setno: 3, id: 'd897a860-5f18-492f-8939-670bf8908bfc' },
  { setno: 4, id: 'a7032c45-89b1-487b-b8a8-39f6081ebee1' },
];
/** New name -> current name (a RegExp for the panel edge, whose name differs between the screens). */
const RENAMES = {
  scConnText: 'connectionLabelOffline',
  scConnIcon: 'lucideLucideWifiOff',
  scMcStatus: 'statusBadgeStatusStopped',
  scMcStatusText: 'statusBadgeStatusStopped2',
  scSetEdge: /^sandcoreSetDisconnected(DualZone)?BorderLeft$/,
};
const TEMP_SOURCE = '{{value | fixed:1 | fallback:"--"}}';
const MOLD_SOURCE = '{{mold | fallback:"---"}}';
const LAYOUT = /^SC Set (\d) – \d khối$/;

const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const items = r => r.items ?? r;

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

async function ensureScript(api) {
  const source = await readFile(resolve(HERE, SCRIPT_NAME), 'utf8');
  const old = items(await api('GET', `/projects/${PROJECT}/code`)).find(a => a.name === SCRIPT_NAME);
  if (!old) return (await api('POST', `/projects/${PROJECT}/code`, { kind: 'SCRIPT', name: SCRIPT_NAME, source })).id;
  if (old.source !== source)
    await api('PATCH', `/projects/${PROJECT}/code/${old.id}`, { kind: 'SCRIPT', name: SCRIPT_NAME, source, revision: old.revision });
  return old.id;
}

/** setno -> id of the session variable sETnMold (created when missing). */
async function ensureMoldVariables(api) {
  const ids = new Map();
  for (const { setno } of SETS) {
    const name = `sET${setno}Mold`;
    const old = items(await api('GET', `/projects/${PROJECT}/variables`)).find(v => v.name === name);
    ids.set(setno, old?.id ?? (await api('POST', `/projects/${PROJECT}/variables`, { name, dataType: 'STRING', scope: 'SESSION' })).id);
  }
  return ids;
}

async function saveScreen(api, screenId, plan) {
  const screen = await api('GET', `/screens/${screenId}`);
  const before = items(await api('GET', `/widgets?screenId=${screenId}`));
  const next = plan(before);
  const changed = before.filter((w, i) => stable(toDesignWidget(w)) !== stable(toDesignWidget(next[i]))).length;
  if (changed) await api('PUT', `/screens/${screenId}/design`, { expectedVersion: screen.designVersion, widgets: next.map(toDesignWidget) });
  const after = items(await api('GET', `/widgets?screenId=${screenId}`));
  assert.equal(after.length, before.length, `${screen.name}: widget count`);
  return { name: screen.name, changed, after };
}

function planSet(widgets, setno, scriptId, masterNames) {
  const next = widgets.map(w => structuredClone(w));
  const find = (to, from) => {
    const matches = next.filter(w => w.name === to || (from instanceof RegExp ? from.test(w.name) : w.name === from));
    assert.equal(matches.length, 1, `SC Set ${setno}: ${to} must match one widget, got ${matches.length}`);
    return matches[0];
  };
  for (const [to, from] of Object.entries(RENAMES)) {
    assert(!masterNames.has(to), `${to} collides with the master layout`);
    find(to, from).name = to;
  }
  const bg = find('scMcStatus'), text = find('scMcStatusText');
  Object.assign(text, { x: bg.x, width: bg.width, config: { ...text.config, align: 'center' } });

  const title = find('sandcoreSetNumber', 'sandcoreSetNumber');
  const isOurs = a => a.event === 'LOAD' && a.action === 'RUN_SCRIPT' && a.config?.assetId === scriptId;
  const old = (title.actions ?? []).find(isOurs);
  title.actions = [...(title.actions ?? []).filter(a => !isOurs(a)), { ...(old?.id ? { id: old.id } : {}), event: 'LOAD',
    action: 'RUN_SCRIPT', config: { assetId: scriptId, function: 'loadSandcoreSet', args: { setno } }, sortOrder: 0 }];
  return next;
}

/** INSTALLED MOLD value: the TEXT whose text is "---" or which already shows the mold variable. */
function planLayout(widgets, moldVarId) {
  const isMold = w => w.type === 'TEXT' && (w.config?.text === '---' || w.config?.textTemplate?.source === MOLD_SOURCE);
  assert.equal(widgets.filter(isMold).length, 1, 'one INSTALLED MOLD value');
  // The value was sized for "---": it spans the mold panel it sits on (16 px from its right edge).
  const mold = widgets.find(isMold);
  const panel = widgets.find(p => p.type !== 'TEXT' && p.x <= mold.x && p.x + p.width >= mold.x + mold.width
    && p.y <= mold.y && p.y + p.height >= mold.y + mold.height);
  assert(panel, 'mold panel');
  const width = Math.round((panel.x + panel.width - mold.x - 16) * 100) / 100;
  return widgets.map(w => {
    const tpl = w.config?.textTemplate;
    if (isMold(w)) return { ...w, width, config: { ...w.config, text: '---',
      textTemplate: { source: MOLD_SOURCE, version: 1, variables: [{ alias: 'mold', tagId: moldVarId }] } } };
    if (tpl?.variables?.length === 1 && tpl.variables[0].alias === 'value')
      return { ...w, config: { ...w.config, textTemplate: { ...tpl, source: TEMP_SOURCE } } };
    return w;
  });
}

async function main() {
  const api = await login();
  const scriptId = await ensureScript(api);
  const moldVars = await ensureMoldVariables(api);
  const masterNames = new Set(items(await api('GET', `/widgets?screenId=${MASTER}`)).map(w => w.name));
  const report = {};
  for (const s of SETS) {
    const saved = await saveScreen(api, s.id, ws => planSet(ws, s.setno, scriptId, masterNames));
    report[saved.name] = saved.changed;
  }
  const layouts = items(await api('GET', `/screens?projectId=${PROJECT}`)).filter(s => LAYOUT.test(s.name));
  assert.equal(layouts.length, 8, 'SC Set layout screens');
  for (const s of layouts) {
    const setno = Number(LAYOUT.exec(s.name)[1]);
    const saved = await saveScreen(api, s.id, ws => planLayout(ws, moldVars.get(setno)));
    const temps = saved.after.filter(w => w.config?.textTemplate?.source === TEMP_SOURCE).length;
    assert(temps >= 16, `${s.name}: ${temps} temperature texts with one decimal`);
    report[saved.name] = saved.changed;
  }
  console.log(JSON.stringify({ script: scriptId, screens: report }, null, 1));
}

main().catch(error => { console.error(error); process.exit(1); });
