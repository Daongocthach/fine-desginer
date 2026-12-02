/**
 * Builds the 3D plant view of A2410028 like the VCAST factory.html reference:
 * the plant model exported from factory.html (8 CAD lines, rebuilt machines,
 * robots, OP1 area, floor and walls; see README "Nhà máy 3D") fills the
 * screen, with line/machine labels on marker parts `LBL_*`, a production-lines
 * panel on the left, plant KPIs on top, active alarms on the right and the
 * state legend at the bottom.
 *
 *   npx ts-node --transpile-only scripts/agent-eval/build-factory-3d.ts
 */
import './env';
import 'reflect-metadata';
import { ModelAssetsService } from '../../src/modules/hmi/model-assets.service';
import {
  ALL, C, LINES, LIST_SCREEN, OEE_RULES, OP1, PLANT_SCREEN, ROBOTS, STATES, ScreenBuilder,
  fillRules, kpiTiles, linkScreen, openScreen, robotChip, robotJointTag, runMain, stateTagName, type Line,
} from './factory-plant';

const MODEL_NAME = 'VCAST_Plant_A2410028.glb';
const GLASS = 'rgba(14,20,28,0.9)';
const b = new ScreenBuilder();

type Part = { key: string; name: string; children?: Part[] };
function partKeys(parts: Part[], into = new Map<string, string>()) {
  for (const part of parts) {
    into.set(part.name, part.key);
    partKeys(part.children ?? [], into);
  }
  return into;
}

/** Labels: line captions like the reference, machine names coloured by state. */
function sceneLabels(keys: Map<string, string>) {
  const labels: Record<string, unknown>[] = [];
  const colorBinds: { id: string; tag: string }[] = [];
  const key = (name: string) => {
    const found = keys.get(name);
    if (!found) throw new Error(`model has no part ${name}`);
    return found;
  };
  LINES.forEach((line, i) =>
    labels.push({ id: `ln${i + 1}`, part: key(`LBL_LINE_${line.key.slice(1)}`), text: `${line.title.toUpperCase()} · ${line.robot}`, color: '#ffffff', background: 'rgba(14,165,233,0.92)', fontSize: 13, offset: [0, 0, 0] }),
  );
  labels.push({ id: 'op1', part: key('LBL_OP1_AREA'), text: 'OP1 AREA · Gia công độc lập', color: '#ffffff', background: 'rgba(14,165,233,0.92)', fontSize: 13, offset: [0, 0, 0] });
  // Machine names coloured by state: off by default (the reference shows only line captions far out).
  if (!process.argv.includes('--machine-labels')) return { labels, colorBinds };
  const machines = [...LINES.flatMap((line) => line.machines.map((x) => ({ x, tag: stateTagName(line.key, x) }))), ...OP1.map((x) => ({ x, tag: stateTagName('OP1', x) }))];
  machines.forEach(({ x, tag }, i) => {
    const id = `m${i + 1}`;
    labels.push({ id, part: key(`LBL_${x.name}${x.op}`), text: `${x.name} ${x.op}`, color: '#e6edf5', background: 'rgba(9,13,19,0.78)', fontSize: 10, offset: [0, 0, 0] });
    colorBinds.push({ id, tag });
  });
  return { labels, colorBinds };
}

/**
 * Robot joints: pivot and axis of each moving joint (the model is exported at
 * the CAD pose, all joints 0°) and its angle bound to the joint's keyframes tag.
 */
function robotJoints(keys: Map<string, string>) {
  const parts: Record<string, unknown> = {};
  const binds: { property: string; tag: string }[] = [];
  for (const robot of ROBOTS)
    for (const joint of robot.joints) {
      const key = keys.get(joint.node);
      if (!key) throw new Error(`model has no part ${joint.node}`);
      parts[key] = { pivot: joint.pivot, axis: joint.axis, motionTime: 0.25 };
      binds.push({ property: `part_${key.replaceAll('/', '_')}_angle`, tag: robotJointTag(joint) });
    }
  return { parts, binds };
}

/** Compact line card of the left panel (like the reference's "Production lines"). */
function lineCard(line: Line, x: number, y: number, w: number, parent: string) {
  const p = b.add('PANEL', line.title, x, y, w, 114, { background: C.row, borderColor: C.border, borderWidth: 1, radius: 10, shadowSize: 'none' }, parent);
  b.text(`${line.title} tiêu đề`, x + 12, y + 6, 64, 22, line.title, { fontSize: 15, fontWeight: 700 }, p);
  robotChip(b, line.robot, x + 74, y + 8, p, true);
  const oee = b.liveText(`${line.title} OEE`, x + w - 112, y + 6, 100, 22, 'OEE {{v | fixed:0}}%', { v: `${line.key}_OEE` }, { fontSize: 15, fontWeight: 700, align: 'right' }, p);
  b.bind(oee, 'color', `${line.key}_OEE`, OEE_RULES, '#ef4444');
  const barW = (w - 24 - 12) / 4;
  line.machines.forEach((machine, i) => {
    const tag = stateTagName(line.key, machine);
    const bar = b.add('RECTANGLE', `${machine.name} vạch`, x + 12 + i * (barW + 4), y + 32, barW, 4, { fill: C.faint, stroke: 'transparent' }, p);
    b.bind(bar, 'fill', tag, fillRules(), C.faint);
    const cellW = (w - 24 - 6) / 2;
    const cx = x + 12 + (i % 2) * (cellW + 6);
    const cy = y + 42 + Math.floor(i / 2) * 25;
    b.add('RECTANGLE', `${machine.name} nền`, cx, cy, cellW, 22, { fill: 'transparent', stroke: 'transparent', background: C.chip, radius: 6 }, p);
    const dot = b.add('ELLIPSE', `${machine.name} đèn`, cx + 8, cy + 7, 8, 8, { fill: C.faint, stroke: 'transparent' }, p);
    b.bind(dot, 'fill', tag, fillRules(), C.faint);
    b.text(`${machine.name} tên`, cx + 22, cy + 2, 80, 18, machine.name, { fontSize: 12, fontWeight: 600 }, p);
    b.text(`${machine.name} OP`, cx + cellW - 40, cy + 2, 32, 18, machine.op, { fontSize: 10, fontWeight: 600, color: C.muted, align: 'right' }, p);
  });
  b.liveText(`${line.title} sản lượng`, x + 12, y + 94, 150, 16, 'Sản lượng {{v | fixed:0}} pcs', { v: `${line.key}_Output` }, { fontSize: 11, color: C.muted }, p);
  const run = b.liveText(`${line.title} máy chạy`, x + w - 132, y + 94, 120, 16, `{{r}}/${line.machines.length} đang chạy`, { r: `${line.key}_Running` }, { fontSize: 11, fontWeight: 600, align: 'right' }, p);
  b.bind(run, 'color', `${line.key}_Running`, [{ op: '==', value: line.machines.length, result: '#22c55e' }], '#f59e0b');
}

function linesPanel() {
  const x = 12, y = 72, w = 360;
  const p = b.panel('Danh sách line', x, y, w, 996, { background: GLASS });
  b.text('Danh sách line tiêu đề', x + 16, y + 10, 180, 22, 'Danh sách line', { fontSize: 15, fontWeight: 700 }, p);
  b.text('Danh sách line đếm', x + 190, y + 10, w - 206, 22, `${LINES.length} line · ${ALL.length} máy`, { fontSize: 12, color: C.muted, align: 'right' }, p);
  LINES.forEach((line, i) => lineCard(line, x + 12, y + 40 + i * 119, w - 24, p));
}

function headerBar() {
  b.add('RECTANGLE', 'Thanh tiêu đề', 0, 0, 1920, 60, { fill: 'transparent', stroke: 'transparent', background: 'rgba(9,13,19,0.94)', borderColor: C.border, borderWidth: 1 });
  b.text('Hệ thống', 20, 8, 400, 16, 'VCAST · CNC PLANT SCADA', { fontSize: 10.5, fontWeight: 600, color: C.muted, letterSpacing: 1.2 });
  b.text('Tiêu đề', 20, 26, 520, 26, 'Nhà máy A2410028 · Sơ đồ 3D', { fontSize: 17, fontWeight: 700 });
  kpiTiles(b, 1920 - 20 - 150 - 6 * 132, 6, 124, 48);
  b.add('DATETIME', 'Đồng hồ', 1920 - 20 - 140, 6, 140, 48, { timeSource: 'realtime', textColor: C.text, fontSize: 14, bold: true, textAlign: 'right' });
}

function alarmPanel() {
  const x = 1564, y = 72, w = 344;
  const p = b.panel('Cảnh báo', x, y, w, 118, { background: GLASS });
  b.text('Cảnh báo tiêu đề', x + 16, y + 10, w - 32, 22, 'Cảnh báo đang hoạt động', { fontSize: 15, fontWeight: 700 }, p);
  const box = b.add('RECTANGLE', 'Cảnh báo CNC47 nền', x + 12, y + 42, w - 24, 62, { fill: 'transparent', stroke: 'transparent', background: 'rgba(239,68,68,0.10)', borderColor: 'rgba(239,68,68,0.45)', borderWidth: 1, radius: 8 }, p);
  const t1 = b.text('Cảnh báo CNC47', x + 26, y + 50, w - 52, 20, 'CNC47 · Line 7 · OP4', { fontSize: 14, fontWeight: 700, color: '#fca5a5' }, p);
  const t2 = b.text('Cảnh báo CNC47 nội dung', x + 26, y + 74, w - 52, 20, 'EX1002 Quá tải trục chính', { fontSize: 13 }, p);
  for (const ref of [box, t1, t2]) b.bind(ref, 'visible', 'L7_CNC47_State', [{ op: '==', value: 3, result: true }], false);
}

function legendBar() {
  const w = 640, x = (1920 - w) / 2 + 186, y = 1016;
  const p = b.panel('Chú thích', x, y, w, 48, { background: GLASS });
  STATES.forEach((s, i) => {
    b.add('ELLIPSE', `${s.text} đèn`, x + 18 + i * 112, y + 20, 8, 8, { fill: s.color, stroke: 'transparent' }, p);
    b.text(`${s.text} nhãn`, x + 32 + i * 112, y + 14, 90, 20, s.text, { fontSize: 12, color: C.muted }, p);
  });
  return b.add('BUTTON', 'Danh sách máy', x + w - 176, y + 8, 164, 32, { text: 'Danh sách máy', icon: 'list', background: 'rgba(56,189,248,0.14)', borderColor: 'rgba(56,189,248,0.45)', borderWidth: 1, radius: 8, color: '#7dd3fc', fontSize: 13, fontWeight: 600 }, p);
}

async function main() {
  const { app, prisma, project, draft, tools, tagIds, save } = await openScreen(PLANT_SCREEN, '#9ba7b0');
  const asset = await prisma.projectAsset.findFirst({ where: { projectId: project.id, name: MODEL_NAME, kind: 'MODEL3D' } });
  if (!asset) throw new Error(`Chưa có model ${MODEL_NAME}: chạy store-model.ts trước`);
  const tree = await app.get(ModelAssetsService, { strict: false }).parts(project.id, asset.url);
  const keys = partKeys((tree?.parts ?? []) as Part[]);
  const { labels, colorBinds } = sceneLabels(keys);
  const joints = robotJoints(keys);

  // Camera as factory.html's default view (world [15,30,36] → [-3,0,0]); the viewer
  // centres the model on the grid, so shift by the plant's centre x (-3.5).
  const scene = b.add('MODEL_3D', 'Nhà máy 3D', 0, 0, 1920, 1080, {
    modelUrl: asset.url, modelFormat: 'glb', modelName: MODEL_NAME, showGrid: false, allowOrbit: true,
    background: '#9ba7b0', camera: { position: [18.5, 30, 36], target: [0.5, 0, 0] }, labels, parts: joints.parts,
  });
  for (const { property, tag } of joints.binds) b.bind(scene, property, tag);
  headerBar();
  linesPanel();
  alarmPanel();
  const button = legendBar();
  for (const { id, tag } of colorBinds) b.rawBind(scene, `label_${id}_color`, tag, fillRules(), C.text);

  const ids = await b.apply(draft, tools, tagIds);
  await linkScreen(prisma, project.id, tools, ids[button], LIST_SCREEN);
  console.log(`${b.widgets.length} widgets, ${b.binds.length} bindings (${joints.binds.length} robot joints), ${labels.length} labels`);
  await save();
}

runMain(main);
