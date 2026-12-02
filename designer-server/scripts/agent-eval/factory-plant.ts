/**
 * Shared data and helpers of the plant A2410028 screens (machine list and 3D
 * plant view, modelled on the VCAST factory.html reference): lines, machines,
 * SIMULATOR tags in `agent-eval-sim`, and a small widget builder that adds
 * widgets through the designer agent's own tools.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import type { Prisma } from '@prisma/client';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { DesignerAgentService } from '../../src/modules/designer-agent/designer-agent.service';
import { runTool } from '../../src/modules/designer-agent/tools/agent-tools';
import { ScreensService } from '../../src/modules/screens/screens.service';
import { resolveProject, resolveUser } from './setup';

export const LIST_SCREEN = 'DanhSach_May_Xuong_A2410028';
export const PLANT_SCREEN = 'NhaMay_A2410028_3D';
const SIM_SOURCE = 'agent-eval-sim';
const SHIFT_MS = 8 * 3600 * 1000;

/** 1 running, 2 stopped, 3 alarm, 0 offline. */
export const STATES = [
  { value: 1, text: 'Đang chạy', color: '#22c55e' },
  { value: 2, text: 'Dừng', color: '#f59e0b' },
  { value: 3, text: 'Báo lỗi', color: '#ef4444' },
  { value: 0, text: 'Mất kết nối', color: '#64748b' },
];
export const C = {
  bg: '#090d13', card: '#0e141c', row: '#131b25', chip: '#1a2430', border: '#1e2a38',
  text: '#e6edf5', muted: '#8494a7', faint: '#576577', accent: '#38bdf8',
};

export type Machine = { name: string; op: string; state: number };
export type Line = { key: string; title: string; robot: string; oee: [number, number]; target: number; machines: Machine[] };

const m = (name: string, op: string, state = 1): Machine => ({ name, op, state });
const ABB = 'ABB IRB 2600';
const FANUC = 'FANUC R-1000iA/80F';
/** Line n = cell Cn of the plan; robots as in factory.html (line 6–8 FANUC). */
export const LINES: Line[] = [
  { key: 'L1', title: 'Line 1', robot: ABB, oee: [74, 82], target: 300, machines: [m('CNC42', 'OP2'), m('MC53', 'OP3'), m('CNC41', 'OP4'), m('MC48', 'OP5')] },
  { key: 'L2', title: 'Line 2', robot: ABB, oee: [64, 72], target: 320, machines: [m('CNC40', 'OP2'), m('MC56', 'OP3'), m('CNC39', 'OP4'), m('MC52', 'OP5')] },
  { key: 'L3', title: 'Line 3', robot: ABB, oee: [66, 74], target: 280, machines: [m('CNC44', 'OP2'), m('MC59', 'OP3'), m('CNC46', 'OP4'), m('MC57', 'OP5')] },
  { key: 'L4', title: 'Line 4', robot: ABB, oee: [62, 70], target: 260, machines: [m('CNC45', 'OP2'), m('MC54', 'OP3'), m('CNC43', 'OP4', 2), m('MC51', 'OP5')] },
  { key: 'L5', title: 'Line 5', robot: ABB, oee: [68, 76], target: 310, machines: [m('CNC56', 'OP2'), m('MC29', 'OP3'), m('CNC55', 'OP4'), m('MC43', 'OP5')] },
  { key: 'L6', title: 'Line 6', robot: FANUC, oee: [78, 86], target: 330, machines: [m('CNC60', 'OP2'), m('MC42', 'OP3'), m('CNC59', 'OP4'), m('MC30', 'OP5')] },
  { key: 'L7', title: 'Line 7', robot: FANUC, oee: [40, 52], target: 180, machines: [m('CNC48', 'OP2'), m('MC58', 'OP3', 2), m('CNC47', 'OP4', 3), m('MC28', 'OP5')] },
  { key: 'L8', title: 'Line 8', robot: FANUC, oee: [58, 66], target: 240, machines: [m('CNC49', 'OP2'), m('MC46', 'OP3'), m('CNC50', 'OP4', 0), m('MC55', 'OP5')] },
];
export const OP1: Machine[] = [m('MC110', 'OP1'), m('MC109', 'OP1', 0), m('MC31', 'OP1', 2), m('MC112', 'OP1'), m('MC111', 'OP1')];
export const ALL = [...LINES.flatMap((l) => l.machines), ...OP1];
const count = (state: number) => ALL.filter((x) => x.state === state).length;
const running = (list: Machine[]) => list.filter((x) => x.state === 1).length;
export const stateTagName = (prefix: string, x: Machine) => `${prefix}_${x.name}_State`;

/**
 * Robot joint motion exported with the plant model (export-factory-glb.cjs):
 * per robot, the moving joints (node name, pivot and axis in model coordinates)
 * and the angle keyframes of one pick/place cycle.
 */
export type RobotJoint = { node: string; pivot: [number, number, number]; axis: [number, number, number]; points: [number, number][] };
export type RobotMotion = { name: string; line: string; brand: string; periodMs: number; offsetMs: number; joints: RobotJoint[] };
export const ROBOTS: RobotMotion[] = (JSON.parse(readFileSync(join(__dirname, 'factory-robots.json'), 'utf8')) as { robots: RobotMotion[] }).robots;
/** One tag per joint, named after its node (ROBOT_L1_1_J2). */
export const robotJointTag = (joint: RobotJoint) => joint.node;

type TagSpec = { name: string; dataType: string; unit?: string; simulation: Record<string, unknown> };
const stateTag = (prefix: string, x: Machine): TagSpec => ({ name: stateTagName(prefix, x), dataType: 'INT', simulation: { mode: 'constant', value: x.state } });

function tagSpecs(): TagSpec[] {
  const tags: TagSpec[] = [];
  LINES.forEach((line, index) => {
    tags.push({ name: `${line.key}_OEE`, dataType: 'FLOAT', unit: '%', simulation: { mode: 'sine', min: line.oee[0], max: line.oee[1], periodMs: 240000 + index * 37000, phase: index } });
    tags.push({ name: `${line.key}_Output`, dataType: 'FLOAT', unit: 'pcs', simulation: { mode: 'sawtooth', min: 0, max: line.target, periodMs: SHIFT_MS } });
    tags.push({ name: `${line.key}_Running`, dataType: 'INT', simulation: { mode: 'constant', value: running(line.machines) } });
    line.machines.forEach((x) => tags.push(stateTag(line.key, x)));
  });
  OP1.forEach((x) => tags.push(stateTag('OP1', x)));
  tags.push({ name: 'OP1_Running', dataType: 'INT', simulation: { mode: 'constant', value: running(OP1) } });
  for (const [state, label] of [[1, 'Running'], [2, 'Stopped'], [3, 'Alarm'], [0, 'Offline']] as const)
    tags.push({ name: `Plant_${label}`, dataType: 'INT', simulation: { mode: 'constant', value: count(state) } });
  const plan = LINES.reduce((sum, line) => sum + line.target, 0);
  tags.push({ name: 'Plant_Output', dataType: 'FLOAT', unit: 'pcs', simulation: { mode: 'sawtooth', min: 0, max: plan, periodMs: SHIFT_MS } });
  for (const robot of ROBOTS)
    for (const joint of robot.joints)
      tags.push({ name: robotJointTag(joint), dataType: 'FLOAT', unit: '°', simulation: { mode: 'keyframes', periodMs: robot.periodMs, offsetMs: robot.offsetMs, points: joint.points } });
  tags.push({ name: 'Plant_OEE', dataType: 'FLOAT', unit: '%', simulation: { mode: 'sine', min: 69, max: 75, periodMs: 300000 } });
  return tags;
}

/** Creates or updates the SIMULATOR tags; tag name → id. */
async function ensureTags(prisma: PrismaService, projectId: string) {
  const source = await prisma.datasource.findFirst({ where: { projectId, name: SIM_SOURCE } });
  if (!source) throw new Error(`Không có datasource ${SIM_SOURCE}`);
  const ids = new Map<string, string>();
  for (const spec of tagSpecs()) {
    const data = { dataType: spec.dataType, unit: spec.unit ?? null, config: { simulation: spec.simulation } as Prisma.InputJsonObject };
    const found = await prisma.tag.findFirst({ where: { datasourceId: source.id, name: spec.name } });
    const tag = found
      ? await prisma.tag.update({ where: { id: found.id }, data })
      : await prisma.tag.create({
          data: { ...data, projectId, datasourceId: source.id, externalId: spec.name, name: spec.name, address: spec.name, access: 'READ' },
        });
    ids.set(spec.name, tag.id);
  }
  return ids;
}

type W = Record<string, unknown>;
type Bind = { ref: string; property: string; tag: string; rules?: unknown[]; defaultResult?: unknown };
type Draft = {
  document: { widgets: unknown[] };
  widget(id: string): { config: Record<string, unknown> };
  bind(widgetId: string, property: string, tagId: string, mode: 'READ', config: Record<string, unknown>): void;
};

export const fillRules = () => STATES.map((s) => ({ op: '==', value: s.value, result: s.color }));
export const STATE_MAP = STATES.map((s) => `"${s.value}":"${s.text}"`).join(':');
export const OEE_RULES = [{ op: '>=', value: 75, result: '#22c55e' }, { op: '>=', value: 60, result: '#f59e0b' }];

/** Collects widgets (absolute px, `ref`s), tag bindings and text templates, then applies them. */
export class ScreenBuilder {
  readonly widgets: W[] = [];
  readonly binds: Bind[] = [];
  private readonly templates = new Map<string, { source: string; vars: Record<string, string> }>();
  private seq = 0;

  add(type: string, name: string, x: number, y: number, width: number, height: number, config: W, parent?: string): string {
    const ref = `w${++this.seq}`;
    this.widgets.push({ ref, type, name, x, y, width, height, config, ...(parent ? { parentWidgetId: parent } : {}) });
    return ref;
  }

  text(name: string, x: number, y: number, w: number, h: number, value: string, style: W, parent?: string) {
    return this.add('TEXT', name, x, y, w, h, { text: value, align: 'left', verticalAlign: 'middle', color: C.text, fontSize: 14, wrap: false, textOverflow: 'ellipsis', ...style }, parent);
  }

  /** TEXT fed by tags through a text template, e.g. `{{v | fixed:0}} %`. */
  liveText(name: string, x: number, y: number, w: number, h: number, source: string, vars: Record<string, string>, style: W, parent?: string) {
    const ref = this.text(name, x, y, w, h, '--', style, parent);
    this.templates.set(ref, { source, vars });
    return ref;
  }

  bind(ref: string, property: string, tag: string, rules?: unknown[], defaultResult?: unknown) {
    this.binds.push({ ref, property, tag, rules, defaultResult });
  }

  /** Binding bind_tags does not take (e.g. MODEL_3D `label_<id>_color`), stored as is. */
  rawBind(ref: string, property: string, tag: string, rules: unknown[], defaultResult: unknown) {
    this.raw.push({ ref, property, tag, rules, defaultResult });
  }

  private readonly raw: Bind[] = [];

  panel(name: string, x: number, y: number, w: number, h: number, style: W = {}) {
    return this.add('PANEL', name, x, y, w, h, { background: C.card, borderColor: C.border, borderWidth: 1, radius: 12, shadowSize: 'none', ...style });
  }

  /** Adds everything to the draft; returns ref → widget id. */
  async apply(draft: Draft, tools: never, tagIds: Map<string, string>) {
    const ids: Record<string, string> = {};
    for (let i = 0; i < this.widgets.length; i += 100) {
      const batch = this.widgets.slice(i, i + 100).map((w) => ({ ...w, parentWidgetId: w.parentWidgetId ? (ids[w.parentWidgetId as string] ?? w.parentWidgetId) : undefined }));
      const added = (await runTool('add_widgets', { widgets: batch }, tools)) as { refs?: Record<string, string> };
      Object.assign(ids, added.refs ?? {});
    }
    const tagId = (name: string) => {
      const id = tagIds.get(name);
      if (!id) throw new Error(`no tag ${name}`);
      return id;
    };
    for (const [ref, { source, vars }] of this.templates) {
      const widget = draft.widget(ids[ref]);
      widget.config = { ...widget.config, textTemplate: { version: 1, source, variables: Object.entries(vars).map(([alias, name]) => ({ alias, tagId: tagId(name) })) } };
    }
    const bindings = this.binds.map((b) => ({
      widgetId: ids[b.ref],
      property: b.property,
      tag: tagId(b.tag),
      ...(b.rules ? { rules: b.rules } : {}),
      ...(b.defaultResult !== undefined ? { defaultResult: b.defaultResult } : {}),
    }));
    // bind_tags takes at most 200 items per call.
    for (let i = 0; i < bindings.length; i += 200) await runTool('bind_tags', { bindings: bindings.slice(i, i + 200) }, tools);
    for (const b of this.raw) draft.bind(ids[b.ref], b.property, tagId(b.tag), 'READ', { rules: b.rules, defaultResult: b.defaultResult });
    return ids;
  }
}

/** Robot brand chip of a line card (ABB red, FANUC yellow). */
export function robotChip(b: ScreenBuilder, robot: string, x: number, y: number, parent: string, small = false) {
  const abb = robot.startsWith('ABB');
  const width = (abb ? 104 : 150) * (small ? 0.82 : 1);
  return b.text('Robot', x, y, width, small ? 18 : 22, robot, {
    fontSize: small ? 9.5 : 11, fontWeight: 600, align: 'center', radius: 6, borderWidth: 1,
    color: abb ? '#fca5a5' : '#fde047', background: abb ? 'rgba(239,68,68,0.12)' : 'rgba(250,204,21,0.12)', borderColor: abb ? 'rgba(239,68,68,0.35)' : 'rgba(250,204,21,0.35)',
  }, parent);
}

/** Plant KPI tiles in a row from `x`: running, stopped, alarm, offline, shift output, OEE. */
export function kpiTiles(b: ScreenBuilder, x: number, y: number, tileW: number, height: number, background: string = C.row) {
  const tiles = [
    { label: 'ĐANG CHẠY', color: '#22c55e', source: `{{v}} / ${ALL.length}`, tag: 'Plant_Running' },
    { label: 'DỪNG', color: '#f59e0b', source: '{{v}}', tag: 'Plant_Stopped' },
    { label: 'BÁO LỖI', color: '#ef4444', source: '{{v}}', tag: 'Plant_Alarm' },
    { label: 'MẤT KẾT NỐI', color: '#64748b', source: '{{v}}', tag: 'Plant_Offline' },
    { label: 'SẢN LƯỢNG CA', color: C.accent, source: '{{v | fixed:0}} pcs', tag: 'Plant_Output' },
    { label: 'OEE XƯỞNG', color: '#6366f1', source: '{{v | fixed:0}} %', tag: 'Plant_OEE' },
  ];
  tiles.forEach((tile, i) => {
    const left = x + i * (tileW + 8);
    const p = b.add('PANEL', `KPI ${tile.label}`, left, y, tileW, height, { background, borderColor: C.border, borderWidth: 1, radius: 10, shadowSize: 'none' });
    b.add('ELLIPSE', `KPI ${tile.label} đèn`, left + 12, y + 10, 8, 8, { fill: tile.color, stroke: 'transparent' }, p);
    b.text(`KPI ${tile.label} nhãn`, left + 26, y + 6, tileW - 34, 16, tile.label, { fontSize: 10.5, fontWeight: 600, color: C.muted }, p);
    b.liveText(`KPI ${tile.label} giá trị`, left + 12, y + height - 30, tileW - 20, 26, tile.source, { v: tile.tag }, { fontSize: height < 56 ? 17 : 20, fontWeight: 700 }, p);
  });
  return x + tiles.length * (tileW + 8);
}

/** Nest context, project (agent-eval), tags and an emptied agent draft of the named screen. */
export async function openScreen(name: string, background: string) {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService, { strict: false });
  const agent = app.get(DesignerAgentService, { strict: false });
  const screens = app.get(ScreensService, { strict: false });
  const user = await resolveUser(prisma);
  const project = await resolveProject(prisma, user.id);
  const tagIds = await ensureTags(prisma, project.id);
  const old = await prisma.screen.findFirst({ where: { projectId: project.id, name } });
  const screen = old
    ? await prisma.screen.update({ where: { id: old.id }, data: { background } })
    : await prisma.screen.create({ data: { projectId: project.id, name, type: 'PAGE', width: 1920, height: 1080, background } });
  const { draft, tools } = await (
    agent as unknown as { proposals: { agentWorkspace(id: string): Promise<{ draft: Draft; tools: never }> } }
  ).proposals.agentWorkspace(screen.id);
  draft.document.widgets = [];
  const save = async () => {
    await screens.saveDesign(screen.id, draft.document as never, { userId: user.id });
    console.log(`screen ${screen.id} (${name}) in project ${project.name}`);
    await app.close();
  };
  return { app, prisma, project, screen, draft, tools, tagIds, save };
}

/** Links a widget to another screen of the project (by name), when it exists. */
export async function linkScreen(prisma: PrismaService, projectId: string, tools: never, widgetId: string, screenName: string) {
  const target = await prisma.screen.findFirst({ where: { projectId, name: screenName } });
  if (target) await runTool('set_navigation', { links: [{ widgetId, screen: target.id }] }, tools);
}

export function runMain(main: () => Promise<void>) {
  main().then(
    () => process.exit(0),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
