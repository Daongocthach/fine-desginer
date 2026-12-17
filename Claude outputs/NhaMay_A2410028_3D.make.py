import json, re, sys
D='/private/tmp/claude-501/s/751742543041/scratchpad/factory/'
s=open(D+'factory.html',encoding='utf-8').read()
A='/uploads/projects/23b2f3ac-3279-468c-bd12-65ea47791b12/assets/'
URL={'models/irb2600.glb':A+'adc041c4-3980-4c64-a2a4-78dcf3e4f93d.glb','models/fanuc.glb':A+'f5d92b07-b7fd-4891-8df3-57d0f21c8ebb.glb',
     'models/line.glb':A+'aa34a790-5eed-454e-946e-f44cccbe3414.glb','models/line_lo.glb':A+'1193235e-f452-4375-9e3a-facc8dc0e642.glb'}
def rep(old,new,count=1):
    global s
    n=s.count(old)
    if n!=count: sys.exit(f'expected {count} of {old!r}, got {n}')
    s=s.replace(old,new)
for k,v in URL.items(): rep(f"'{k}'",f"'{v}'")
J={f'models/{n}.json':json.load(open(D+f'models/{n}.json')) for n in ['robots','robots_fanuc','line']}
rep("fetch(cfgUrl).then((r) => r.json())","Promise.resolve(JSONS[cfgUrl])")
rep("fetch('models/line.json').then((r) => r.json())","Promise.resolve(JSONS['models/line.json'])")
rep("import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';\n",
    "import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';\nconst JSONS = "+json.dumps(J,separators=(',',':'))+";\n")
# Trạng thái máy theo tag: mô phỏng không đổi trạng thái máy đã có dữ liệu thật
rep("    const p = Math.random();\n","    const p = m.live ? 1 : Math.random();\n")
rep("ms, oee: ms.reduce((a, m) => a + oee(m), 0) / ms.length, out: machines.get(c.ids[3]).parts,",
    "ms, oee: c.liveOee ?? ms.reduce((a, m) => a + oee(m), 0) / ms.length, out: c.liveOut ?? machines.get(c.ids[3]).parts,")
rep('<span class="pill"><span class="dot"></span>SIMULATION</span>','<span class="pill" id="pill"><span class="dot"></span><span id="pillT">SIMULATION</span></span>')
rep("  .clock { text-align: right; }","  .pill.live { color: var(--run); background: rgba(34,197,94,.1); border-color: rgba(34,197,94,.3); } .pill.live .dot { background: var(--run); }\n  .clock { text-align: right; }")

# Bấm 1 máy: bay tới máy đó và tô xanh cả thân máy (không chỉ khung mảnh)
rep("if (hit) select(hit.object.userData.ids[hit.instanceId], false);","if (hit) select(hit.object.userData.ids[hit.instanceId], true);")
rep("setInstColor(m, 'shell', colorByState ?","setInstColor(m, 'shell', selected === m.id ? 0x7cc8f5 : colorByState ?")

# Panel vẽ lại innerHTML khi tag/mô phỏng cập nhật: nếu vẽ lại giữa lúc nhấn và nhả chuột thì
# trình duyệt không phát click (phần tử lúc nhấn đã bị gỡ) -> xử lý ở pointerup với phần tử nhớ lúc pointerdown.
rep("function onPanelClick(e) {\n  if (e.target.closest('[data-close]')) { select(null); return; }\n  if (e.target.closest('[data-crumb]')) { focusLine(null); return; }\n  const id = e.target.closest('[data-id]')?.dataset.id;\n  if (id) { select(id, true); return; }\n  const line = e.target.closest('[data-line]')?.dataset.line;",
    "let pressed = null;\nfunction onPanelDown(e) { pressed = e.button === 0 ? { el: e.target, x: e.clientX, y: e.clientY } : null; }\nfunction onPanelUp(e) {\n  const p = pressed; pressed = null;\n  if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) return;\n  const t = p.el;\n  if (t.closest('[data-close]')) { select(null); return; }\n  if (t.closest('[data-crumb]')) { focusLine(null); return; }\n  const id = t.closest('[data-id]')?.dataset.id;\n  if (id) { select(id, true); return; }\n  const line = t.closest('[data-line]')?.dataset.line;")
rep("['side', 'detail', 'alarmBox', 'crumbs'].forEach((id) => $(id).addEventListener('click', onPanelClick));",
    "['side', 'detail', 'alarmBox', 'crumbs'].forEach((id) => $(id).addEventListener('pointerdown', onPanelDown));\naddEventListener('pointerup', onPanelUp);")
LIVE = r"""
// ---- Dữ liệu thật: tag của project FineDesign (window.fine, htmlTagRefs của widget) ----
// <Lx|OP1>_<máy>_State: 0 mất kết nối, 1 chạy, 2 dừng, 3 lỗi; Lx_Output, Lx_OEE cho thẻ line.
const TAG_STATE = { 0: 'OFF', 1: 'RUN', 2: 'IDLE', 3: 'ALARM' };
const tagFns = new Map();
for (const m of machines.values()) {
  tagFns.set(`${m.cell === 'OP1' ? 'OP1' : 'L' + m.cell.slice(1)}_${m.id}_State`, (v) => {
    const st = TAG_STATE[Math.round(Number(v))];
    if (!st) return;
    m.live = true;
    const patch = { state: st };
    if (st === 'ALARM' && m.state !== 'ALARM') patch.alarm = ALARMS[[...m.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % ALARMS.length];
    applyUpdate(m.id, patch);
  });
}
for (const c of LINES) {
  const n = c.name.slice(1), num = (v) => (v === null || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
  tagFns.set(`L${n}_Output`, (v) => (c.liveOut = num(v)));
  tagFns.set(`L${n}_OEE`, (v) => { const x = num(v); c.liveOee = x === undefined ? undefined : x > 1 ? x / 100 : x; });
}
const TAG_NAMES = __TAG_NAMES__;
if (TAG_NAMES.some((n) => !tagFns.has(n)) || tagFns.size !== TAG_NAMES.length) console.warn('tag list out of sync', [...tagFns.keys()].filter((n) => !TAG_NAMES.includes(n)));
if (window.fine) fine.subscribe(__TAG_NAMES__, (vals) => {
  let live = false;
  for (const [k, v] of Object.entries(vals)) if (v !== undefined && v !== null) { tagFns.get(k)?.(v); live = true; }
  if (!live) return;
  $('pill').classList.add('live'); $('pillT').textContent = 'LIVE';
  refreshPanels();
});
"""
rep("machines.forEach(refreshMachine);\nrefreshPanels();\ndocument.getElementById('loading').remove();",
    LIVE+"machines.forEach(refreshMachine);\nrefreshPanels();\ndocument.getElementById('loading').remove();")
names=[l.split('|')[0] for l in open('/private/tmp/claude-501/s/751742543041/scratchpad/build/tags.txt').read().split()]
s=s.replace('__TAG_NAMES__', json.dumps(names))
open('/private/tmp/claude-501/s/751742543041/scratchpad/build/factory.full.html','w',encoding='utf-8').write(s)
print('ok', len(s))
