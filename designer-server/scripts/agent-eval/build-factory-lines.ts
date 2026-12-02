/**
 * Builds "Danh sách máy theo line" for plant A2410028 in the agent-eval project
 * (like the "Production lines" panel of the VCAST factory.html reference): one
 * card per line with OEE, its machines and their state, shift output and
 * running count, plus the OP1 standalone area and plant KPIs. Values come from
 * SIMULATOR tags (see factory-plant.ts).
 *
 *   npx ts-node --transpile-only scripts/agent-eval/build-factory-lines.ts
 */
import './env';
import 'reflect-metadata';
import {
  C, LINES, LIST_SCREEN, OEE_RULES, OP1, PLANT_SCREEN, STATES, STATE_MAP, ScreenBuilder,
  fillRules, kpiTiles, linkScreen, openScreen, robotChip, runMain, type Line, type Machine,
} from './factory-plant';

const b = new ScreenBuilder();

function machineRow(prefix: string, x: Machine, ox: number, oy: number, width: number, parent: string) {
  const tag = `${prefix}_${x.name}_State`;
    b.add('RECTANGLE', `${x.name} nền`, ox, oy, width, 54, { fill: 'transparent', stroke: 'transparent', background: C.row, radius: 8 }, parent);
  const strip = b.add('RECTANGLE', `${x.name} vạch trạng thái`, ox, oy + 8, 4, 38, { fill: C.faint, stroke: 'transparent' }, parent);
  const dot = b.add('ELLIPSE', `${x.name} đèn`, ox + 16, oy + 13, 10, 10, { fill: C.faint, stroke: 'transparent' }, parent);
  b.binds.push({ ref: strip, property: 'fill', tag, rules: fillRules(), defaultResult: C.faint }, { ref: dot, property: 'fill', tag, rules: fillRules(), defaultResult: C.faint });
  b.text(`${x.name} tên`, ox + 34, oy + 6, 130, 22, x.name, { fontSize: 16, fontWeight: 600 }, parent);
  b.text(`${x.name} loại`, ox + 34, oy + 30, 150, 16, x.name.startsWith('CNC') ? 'Máy tiện CNC' : 'Máy phay MC', { fontSize: 11, color: C.muted }, parent);
  b.text(`${x.name} OP`, ox + width - 58, oy + 8, 46, 20, x.op, { fontSize: 11, fontWeight: 600, color: C.muted, align: 'center', background: C.chip, radius: 5 }, parent);
  const status = b.liveText(`${x.name} trạng thái`, ox + width - 162, oy + 31, 150, 18, `{{s | map:${STATE_MAP} | fallback:"--"}}`, { s: tag }, { fontSize: 12, fontWeight: 600, align: 'right', color: C.faint }, parent);
  b.bind(status, 'color', tag, fillRules(), C.faint);
}

function lineCard(line: Line, x: number, y: number) {
  const W = 360;
  const p = b.panel(line.title, x, y, W, 476);
  b.text(`${line.title} tiêu đề`, x + 16, y + 12, 150, 30, line.title, { fontSize: 22, fontWeight: 700 }, p);
  robotChip(b, line.robot, x + 16, y + 46, p);
  b.text('OEE nhãn', x + 230, y + 12, 114, 16, 'OEE', { fontSize: 11, fontWeight: 600, color: C.muted, align: 'right' }, p);
  const oee = b.liveText('OEE', x + 200, y + 28, 144, 36, '{{v | fixed:0}} %', { v: `${line.key}_OEE` }, { fontSize: 28, fontWeight: 700, align: 'right' }, p);
  b.binds.push({ ref: oee, property: 'color', tag: `${line.key}_OEE`, rules: OEE_RULES, defaultResult: '#ef4444' });
  const bar = b.add('PROGRESS_BAR', 'OEE thanh', x + 16, y + 76, W - 32, 6, { min: 0, max: 100, showValue: false, trackColor: C.chip, color: '#22c55e', barRadius: 3 }, p);
  b.binds.push({ ref: bar, property: 'value', tag: `${line.key}_OEE` }, { ref: bar, property: 'color', tag: `${line.key}_OEE`, rules: OEE_RULES, defaultResult: '#ef4444' });
  line.machines.forEach((machine, i) => machineRow(line.key, machine, x + 16, y + 94 + i * 62, W - 32, p));
  b.add('RECTANGLE', 'Kẻ ngang', x + 16, y + 350, W - 32, 1, { fill: C.border, stroke: 'transparent' }, p);
  b.text('Sản lượng nhãn', x + 16, y + 362, 160, 16, 'SẢN LƯỢNG CA', { fontSize: 11, fontWeight: 600, color: C.muted }, p);
  b.liveText('Sản lượng', x + 16, y + 380, 170, 32, '{{v | fixed:0}} pcs', { v: `${line.key}_Output` }, { fontSize: 24, fontWeight: 700 }, p);
  b.text('Máy chạy nhãn', x + 190, y + 362, 154, 16, 'MÁY ĐANG CHẠY', { fontSize: 11, fontWeight: 600, color: C.muted, align: 'right' }, p);
  const run = b.liveText('Máy chạy', x + 190, y + 380, 154, 32, `{{r}} / ${line.machines.length}`, { r: `${line.key}_Running` }, { fontSize: 24, fontWeight: 700, align: 'right' }, p);
  b.binds.push({ ref: run, property: 'color', tag: `${line.key}_Running`, rules: [{ op: '==', value: line.machines.length, result: '#22c55e' }], defaultResult: '#f59e0b' });
  b.text('Kế hoạch', x + 16, y + 424, W - 32, 16, `Tiến độ kế hoạch ca · ${line.target} pcs`, { fontSize: 11, color: C.muted }, p);
  const plan = b.add('PROGRESS_BAR', 'Tiến độ ca', x + 16, y + 446, W - 32, 10, { min: 0, max: line.target, showValue: false, trackColor: C.chip, color: C.accent, barRadius: 5 }, p);
  b.binds.push({ ref: plan, property: 'value', tag: `${line.key}_Output` });
}

function op1Card(x: number, y: number) {
  const W = 368;
  const p = b.panel('OP1 AREA', x, y, W, 476);
  b.text('OP1 tiêu đề', x + 16, y + 12, 150, 30, 'OP1 AREA', { fontSize: 22, fontWeight: 700 }, p);
  b.text('OP1 mô tả', x + 16, y + 46, 130, 22, 'Gia công độc lập', { fontSize: 11, fontWeight: 600, align: 'center', radius: 6, color: '#7dd3fc', background: 'rgba(56,189,248,0.12)', borderColor: 'rgba(56,189,248,0.35)', borderWidth: 1 }, p);
  b.text('OP1 chạy nhãn', x + 200, y + 12, 152, 16, 'MÁY ĐANG CHẠY', { fontSize: 11, fontWeight: 600, color: C.muted, align: 'right' }, p);
  const run = b.liveText('OP1 máy chạy', x + 200, y + 28, 152, 36, `{{r}} / ${OP1.length}`, { r: 'OP1_Running' }, { fontSize: 28, fontWeight: 700, align: 'right' }, p);
  b.binds.push({ ref: run, property: 'color', tag: 'OP1_Running', rules: [{ op: '==', value: OP1.length, result: '#22c55e' }], defaultResult: '#f59e0b' });
  OP1.forEach((machine, i) => machineRow('OP1', machine, x + 16, y + 84 + i * 62, W - 32, p));
  b.add('RECTANGLE', 'Kẻ ngang', x + 16, y + 404, W - 32, 1, { fill: C.border, stroke: 'transparent' }, p);
  b.text('Thiết bị phụ nhãn', x + 16, y + 414, W - 32, 16, 'THIẾT BỊ PHỤ', { fontSize: 11, fontWeight: 600, color: C.muted }, p);
  b.text('Thiết bị phụ', x + 16, y + 434, W - 32, 26, 'Bàn gá hàng  ·  Máy đo độ nghiêng (MĐĐN)', { fontSize: 14 }, p);
}

function statusCard(x: number, y: number) {
  const W = 368;
  const p = b.panel('Trạng thái xưởng', x, y, W, 476);
  b.text('Trạng thái tiêu đề', x + 16, y + 12, W - 32, 30, 'Trạng thái máy', { fontSize: 18, fontWeight: 700 }, p);
  const totals = [['Running', 0], ['Stopped', 1], ['Alarm', 2], ['Offline', 3]] as const;
  totals.forEach(([label, index], i) => {
    const s = STATES[index];
    const oy = y + 54 + i * 50;
    b.add('RECTANGLE', `${s.text} nền`, x + 16, oy, W - 32, 42, { fill: 'transparent', stroke: 'transparent', background: C.row, radius: 8 }, p);
    b.add('ELLIPSE', `${s.text} đèn`, x + 30, oy + 16, 10, 10, { fill: s.color, stroke: 'transparent' }, p);
    b.text(`${s.text} nhãn`, x + 50, oy + 10, 180, 22, s.text, { fontSize: 14, fontWeight: 600 }, p);
    b.liveText(`${s.text} số máy`, x + 230, oy + 8, 106, 26, '{{n}} máy', { n: `Plant_${label}` }, { fontSize: 18, fontWeight: 700, align: 'right', color: s.color }, p);
  });
  b.text('Cảnh báo tiêu đề', x + 16, y + 262, W - 32, 22, 'Cảnh báo đang hoạt động', { fontSize: 14, fontWeight: 700 }, p);
  const box = b.add('RECTANGLE', 'Cảnh báo CNC47 nền', x + 16, y + 292, W - 32, 64, { fill: 'transparent', stroke: 'transparent', background: 'rgba(239,68,68,0.10)', borderColor: 'rgba(239,68,68,0.45)', borderWidth: 1, radius: 8 }, p);
  const t1 = b.text('Cảnh báo CNC47', x + 30, y + 300, W - 60, 22, 'CNC47 · Line 7 · OP4', { fontSize: 14, fontWeight: 700, color: '#fca5a5' }, p);
  const t2 = b.text('Cảnh báo CNC47 nội dung', x + 30, y + 324, W - 60, 22, 'EX1002 Quá tải trục chính', { fontSize: 13, color: C.text }, p);
  for (const ref of [box, t1, t2])
    b.binds.push({ ref, property: 'visible', tag: 'L7_CNC47_State', rules: [{ op: '==', value: 3, result: true }], defaultResult: false });
  return b.add('BUTTON', 'Mở sơ đồ 3D', x + 16, y + 418, W - 32, 42, { text: 'Mở sơ đồ 3D xưởng', icon: 'box', background: 'rgba(56,189,248,0.14)', borderColor: 'rgba(56,189,248,0.45)', borderWidth: 1, radius: 8, color: '#7dd3fc', fontSize: 14, fontWeight: 600 }, p);
}

function header() {
  b.text('Hệ thống', 24, 10, 600, 16, 'VCAST · CNC PLANT SCADA', { fontSize: 11, fontWeight: 600, color: C.muted, letterSpacing: 1.2 });
  b.text('Tiêu đề', 24, 28, 820, 34, 'Xưởng A2410028 · Danh sách máy theo line', { fontSize: 24, fontWeight: 700 });
  kpiTiles(b, 1896 - 168 - 6 * 148, 8, 140, 60);
  b.add('DATETIME', 'Đồng hồ', 1896 - 160, 8, 160, 60, { timeSource: 'realtime', textColor: C.text, fontSize: 16, bold: true, textAlign: 'right' });
}

async function main() {
  const { prisma, project, draft, tools, tagIds, save } = await openScreen(LIST_SCREEN, C.bg);
  header();
  LINES.forEach((line, i) => lineCard(line, 24 + (i % 4) * 376, 88 + Math.floor(i / 4) * 492));
  op1Card(1528, 88);
  const button = statusCard(1528, 580);
  const ids = await b.apply(draft, tools, tagIds);
  await linkScreen(prisma, project.id, tools, ids[button], PLANT_SCREEN);
  console.log(`${b.widgets.length} widgets, ${b.binds.length} bindings, ${tagIds.size} tags`);
  await save();
}

runMain(main);
