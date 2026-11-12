#!/usr/bin/env node
/**
 * Installed mold of the Sandcore overview (project SCADA_SYSTEM, screen "Sandcore"):
 *  - REST API "device_info": GET http://192.168.8.62:82/api/v1/devices/{{device}}/ (created when missing);
 *  - uploads ./machine-info.js as the project script "machine-info.js" (it calls ctx.api('device_info', { device }));
 *  - each machine heading (S-MC1..4-AL) runs loadMachineInfo on LOAD, which writes data.mold.code into the
 *    INSTALLED MOLD box and the "Mold:" value of the machine row; both start as "---" instead of mock codes;
 *  - the two mold texts are renamed sMcNInstalledMold / sMcNMoldText: ctx.widget('b') also hit the "b" of the
 *    master layout (Layout - Main), so the role text of the sidebar showed the mold code;
 *  - the "Mold:" value gets room for a full mold code, so "· Temperature points" is placed after it on every card.
 *
 * Node >= 22. HTTP only, idempotent. Run: node scripts/scada-system/sc-installed-mold.mjs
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
const SCREEN = '8421d3cb-a3e6-4ec3-9080-9124fd4e8d2b'; // Sandcore
const SCRIPT_NAME = 'machine-info.js';
const API_NAME = 'device_info';
const API_URL = 'http://192.168.8.62:82/api/v1/devices/{{device}}/';
const EMPTY = '---';
/** Machine heading -> installed mold box [old name, new name], "Mold:" label/value and the temperature points texts after it. */
const MACHINES = [
  { heading: 'span7', mold: ['strong8', 'sMc1InstalledMold'], label: 'small3', value: ['b', 'sMc1MoldText'], points: 'small4', count: ['b2', 'scMc1TempPoints'] },
  { heading: 'span10', mold: ['strong11', 'sMc2InstalledMold'], label: 'small7', value: ['b3', 'sMc2MoldText'], points: 'small8', count: ['b4', 'scMc2TempPoints'] },
  { heading: 'span13', mold: ['strong14', 'sMc3InstalledMold'], label: 'small11', value: ['b5', 'sMc3MoldText'], points: 'small12', count: ['b6', 'scMc3TempPoints'] },
  { heading: 'span16', mold: ['strong17', 'sMc4InstalledMold'], label: 'small15', value: ['b7', 'sMc4MoldText'], points: 'small16', count: ['b8', 'scMc4TempPoints'] },
];
/** Row layout relative to the "Mold:" label: room for a 12-char mold code ("A2512110-SE1") plus a 10px gap. */
const ROW = { valueDx: 43.58, valueW: 115.22, pointsDx: 168.8, countDx: 328.58 };

/** Positions are saved with 2 decimals; rounding keeps a second run "unchanged". */
const at = (x, dx) => Math.round((x + dx) * 100) / 100;
const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);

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

async function ensureApi(api) {
  const list = await api('GET', `/projects/${PROJECT}/datasources`);
  const old = list.find(d => d.name === API_NAME);
  const config = {
    url: API_URL, method: 'GET', auth: { type: 'none' }, headers: {}, body: null, bodyType: 'raw', rowsPath: '',
    keyColumn: null, formFields: [], pollIntervalMs: 5000, saveToVariables: [],
    description: 'Thông tin máy (khuôn đang lắp data.mold.code) theo mã máy {{device}}',
  };
  if (!old) {
    await api('POST', `/projects/${PROJECT}/datasources`, { name: API_NAME, externalId: randomUUID(), type: 'HTTP_API', config });
    return 'created';
  }
  if (old.config?.url === API_URL) return 'unchanged';
  await api('PATCH', `/projects/${PROJECT}/datasources/${old.id}`, { config: { ...old.config, url: API_URL, description: config.description } });
  return 'updated';
}

async function ensureScript(api) {
  const source = await readFile(resolve(HERE, SCRIPT_NAME), 'utf8');
  const list = await api('GET', `/projects/${PROJECT}/code`);
  const old = (list.items ?? list).find(a => a.name === SCRIPT_NAME);
  if (!old) return (await api('POST', `/projects/${PROJECT}/code`, { kind: 'SCRIPT', name: SCRIPT_NAME, source })).id;
  if (old.source !== source)
    await api('PATCH', `/projects/${PROJECT}/code/${old.id}`, { kind: 'SCRIPT', name: SCRIPT_NAME, source, revision: old.revision });
  return old.id;
}

function plan(widgets, scriptId) {
  const byName = new Map(widgets.map(w => [w.name, w]));
  const next = new Map(widgets.map(w => [w.id, w]));
  /** A name, or [old, new] when sc-sandcore-live.mjs may already have renamed the widget (it is not renamed here). */
  const need = name => {
    const w = Array.isArray(name) ? byName.get(name[1]) ?? byName.get(name[0]) : byName.get(name);
    assert(w, `missing widget ${name}`);
    return next.get(w.id);
  };
  /** [old, new] name: finds the widget by either name and gives it the new one. */
  const renamed = ([from, to]) => { const w = byName.get(to) ?? byName.get(from); assert(w, `missing widget ${to}`); return { ...next.get(w.id), name: to }; };
  const put = w => next.set(w.id, w);
  const setText = (w, text) => put({ ...w, config: { ...w.config, text } });

  for (const m of MACHINES) {
    const heading = need(m.heading);
    const device = String(heading.config.text ?? '').trim();
    assert(/^S-MC\d+-AL$/.test(device), `${m.heading} is not a machine name: ${device}`);
    setText(renamed(m.mold), EMPTY);
    const label = need(m.label);
    const value = renamed(m.value);
    put({ ...value, x: at(label.x, ROW.valueDx), width: ROW.valueW, config: { ...value.config, text: EMPTY } });
    put({ ...need(m.points), x: at(label.x, ROW.pointsDx) });
    put({ ...need(m.count), x: at(label.x, ROW.countDx) });

    const isOurs = a => a.event === 'LOAD' && a.action === 'RUN_SCRIPT' && a.config?.assetId === scriptId;
    const old = (heading.actions ?? []).find(isOurs);
    const action = { ...(old?.id ? { id: old.id } : {}), event: 'LOAD', action: 'RUN_SCRIPT', config: {
      assetId: scriptId, function: 'loadMachineInfo', args: { device, moldWidgets: [m.mold[1], m.value[1]] } }, sortOrder: 0 };
    put({ ...need(m.heading), actions: [...(heading.actions ?? []).filter(a => !isOurs(a)), action] });
  }
  const list = widgets.map(w => next.get(w.id));
  const changed = widgets.filter(w => stable(toDesignWidget(w)) !== stable(toDesignWidget(next.get(w.id)))).length;
  return { list, changed };
}

async function main() {
  const api = await login();
  const apiStatus = await ensureApi(api);
  const scriptId = await ensureScript(api);
  const screen = await api('GET', `/screens/${SCREEN}`);
  const before = (r => r.items ?? r)(await api('GET', `/widgets?screenId=${SCREEN}`));
  const { list, changed } = plan(before, scriptId);
  if (changed) await api('PUT', `/screens/${SCREEN}/design`, { expectedVersion: screen.designVersion, widgets: list.map(toDesignWidget) });

  const after = (r => r.items ?? r)(await api('GET', `/widgets?screenId=${SCREEN}`));
  assert.equal(after.length, before.length, 'widget count');
  const byName = new Map(after.map(w => [w.name, w]));
  for (const m of MACHINES) {
    const action = (byName.get(m.heading).actions ?? []).find(a => a.event === 'LOAD' && a.config?.assetId === scriptId);
    assert(action, `${m.heading}: LOAD action not saved`);
    assert.equal(byName.get(m.mold[1])?.config.text, EMPTY, `${m.mold[1]}: not saved`);
    assert(byName.get(m.value[1]), `${m.value[1]}: not saved`);
  }
  for (const device of MACHINES.map(m => byName.get(m.heading).config.text)) {
    const r = await api('POST', `/projects/${PROJECT}/datasources/http-api/call`, { name: API_NAME, vars: { device } });
    console.log(`${device}: installed mold ${r?.data?.mold?.code ?? EMPTY}`);
  }
  console.log(JSON.stringify({ api: apiStatus, script: scriptId, screen: changed ? `updated (${changed} widgets)` : 'unchanged' }));
}

main().catch(error => { console.error(error); process.exit(1); });
