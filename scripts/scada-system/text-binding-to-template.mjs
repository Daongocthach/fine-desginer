#!/usr/bin/env node
/**
 * Converts legacy TEXT widgets (a READ binding on the "text" property) to the text template style:
 * config.textTemplate = {{value | fallback:"<static text or --->"}} fed by the same tag.
 *
 * Bindings without transform are converted. Value rules with "==" (e.g. 1→"AA", 2→"AB") become a
 * value table: {{value | map:"1":"AA":"2":"AB" | fallback:"<defaultResult>"}}. Other rule operators
 * have no equivalent and are reported, not changed.
 *
 * Node >= 22. HTTP only, idempotent. Run: node scripts/scada-system/text-binding-to-template.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const SCREENS = [
  { name: 'AC Set 1', id: '67d30746-169e-4f82-84eb-57b0ec6bedc5' },
  { name: 'AC Set 2', id: '72627dc5-32fe-45e3-bf3a-87b44775b8ba' },
  { name: 'Aluminium Casting', id: 'ed906ee3-8504-493c-a2f4-87d0ee192516' },
];
const ALIAS = 'value';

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

const plainText = w => typeof w.config?.text === 'string' && w.config.text.trim() ? w.config.text : '--';
const RULE_OPS_OK = b => (b.config?.rules ?? []).every(r => r.op === '==');
const hasOtherConfig = b => Object.keys(b.config ?? {}).some(k => k !== 'rules' && k !== 'defaultResult');
const isConvertible = b => b.property === 'text' && b.bindingType === 'READ' && b.tagId
  && !hasOtherConfig(b) && RULE_OPS_OK(b);
/** Value table source for "==" rules; the default result (or the static text) is the fallback. */
const quoted = t => `"${String(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
function sourceOf(binding, widget) {
  const rules = binding.config?.rules ?? [];
  const fallback = binding.config?.defaultResult ?? plainText(widget);
  const map = rules.length ? ` | map${rules.map(r => `:${quoted(r.value)}:${quoted(r.result)}`).join('')}` : '';
  return `{{${ALIAS}${map} | fallback:${quoted(fallback)}}}`;
}

async function convertScreen(api, s) {
  const screen = await api('GET', `/screens/${s.id}`);
  const rows = await api('GET', `/widgets?screenId=${s.id}`);
  const before = rows.items ?? rows;
  const converted = [];
  const skipped = [];
  const next = before.map(w => {
    const legacy = (w.bindings ?? []).filter(b => b.property === 'text');
    if (!legacy.length) return w;
    const binding = legacy[0];
    if (!isConvertible(binding) || legacy.length > 1) { skipped.push(w.name); return w; }
    const source = sourceOf(binding, w);
    converted.push(w.name);
    return {
      ...w,
      config: { ...(w.config ?? {}), textTemplate: {
        version: 1, source, variables: [{ alias: ALIAS, tagId: binding.tagId }],
      } },
      bindings: (w.bindings ?? []).filter(b => b.property !== 'text'),
    };
  });
  if (!converted.length) return { screen: s.name, converted: 0, skipped: skipped.length };
  await api('PUT', `/screens/${s.id}/design`, { expectedVersion: screen.designVersion, widgets: next.map(toDesignWidget) });
  const after = await api('GET', `/widgets?screenId=${s.id}`);
  const afterList = after.items ?? after;
  assert.equal(afterList.length, before.length, `${s.name}: widget count`);
  for (const name of converted) {
    const w = afterList.find(x => x.name === name);
    assert(w.config?.textTemplate?.variables?.length === 1, `${s.name}: ${name} template missing`);
    assert(!(w.bindings ?? []).some(b => b.property === 'text'), `${s.name}: ${name} legacy binding left`);
  }
  return { screen: s.name, converted: converted.length, skipped: skipped.length };
}

async function main() {
  const api = await login();
  const report = [];
  for (const s of SCREENS) report.push(await convertScreen(api, s));
  console.table(report);
}

main().catch(err => { console.error(err); process.exit(1); });
