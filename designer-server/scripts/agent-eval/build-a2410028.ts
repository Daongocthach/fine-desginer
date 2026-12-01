/**
 * Builds the "Sơ đồ máy chuyền A2410028" 3D screen in the agent-eval project
 * with the designer agent's own tools (no model call): CNC/MC machine models
 * like the reference VMC photo, robots, line in/out conveyors, laid out from
 * the floor plan in image pixels.
 */
import './env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { DesignerAgentService } from '../../src/modules/designer-agent/designer-agent.service';
import { runTool } from '../../src/modules/designer-agent/tools/agent-tools';
import { ScreensService } from '../../src/modules/screens/screens.service';
import { resolveProject, resolveUser } from './setup';

const SCREEN_NAME = 'SoDo_May_Chuyen_A2410028';

/** Vertical machining centre like the reference photo; `accent` = legend colour. */
function vmcParts(accent: string) {
  const white = '#f3f4f6';
  return [
    { name: 'Base', shape: 'box', size: [1.9, 0.2, 1.7], at: [0, 0.1, 0], color: '#374151' },
    { name: 'Skirt', shape: 'box', size: [1.84, 0.5, 1.64], at: [0, 0.45, 0], color: accent },
    { name: 'Body', shape: 'box', size: [1.8, 1.35, 1.6], at: [0, 1.375, 0], color: white },
    { name: 'Roof', shape: 'box', size: [1.84, 0.22, 1.64], at: [0, 2.16, 0], color: accent },
    { name: 'Door', shape: 'box', size: [1.0, 1.05, 0.05], at: [-0.25, 1.35, 0.82], color: '#e5e7eb', motion: 'move', axis: 'x', limits: [-0.45, 0] },
    { name: 'Window', shape: 'box', size: [0.72, 0.55, 0.02], at: [0, 0.12, 0.035], color: '#7dd3fc', parent: 'Door' },
    { name: 'Handle', shape: 'box', size: [0.04, 0.4, 0.05], at: [0.44, -0.1, 0.05], color: '#6b7280', parent: 'Door' },
    { name: 'Badge', shape: 'box', size: [0.5, 0.12, 0.02], at: [-0.25, 1.95, 0.81], color: accent },
    { name: 'Panel', shape: 'box', size: [0.38, 0.7, 0.12], at: [0.62, 1.4, 0.88], color: '#1f2937' },
    { name: 'Screen', shape: 'box', size: [0.28, 0.2, 0.02], at: [0, 0.15, 0.07], color: '#38bdf8', parent: 'Panel' },
    { name: 'Keys', shape: 'box', size: [0.28, 0.2, 0.02], at: [0, -0.15, 0.07], color: '#9ca3af', parent: 'Panel' },
    { name: 'LampPole', shape: 'cylinder', size: [0.04, 0.2], at: [0.8, 2.37, 0.6], color: '#6b7280' },
    { name: 'LampGreen', shape: 'cylinder', size: [0.09, 0.09], at: [0.8, 2.52, 0.6], color: '#16a34a' },
    { name: 'LampYellow', shape: 'cylinder', size: [0.09, 0.09], at: [0.8, 2.61, 0.6], color: '#facc15' },
    { name: 'LampRed', shape: 'cylinder', size: [0.09, 0.09], at: [0.8, 2.7, 0.6], color: '#dc2626' },
  ];
}

/** Cells of the plan: centre x of the cell, y of its machine rows, machines TL TR BL BR, top/bottom line. */
const CELLS = [
  { cell: 'C5', x: 500, rows: [43, 123], m: ['CNC56 OP2', 'MC29 OP3', 'MC43 OP5', 'CNC55 OP4'], top: 'LINE IN' },
  { cell: 'C1', x: 748, rows: [43, 123], m: ['MC53 OP3', 'CNC42 OP2', 'CNC41 OP4', 'MC48 OP5'], top: 'LINE IN' },
  { cell: 'C6', x: 500, rows: [238, 319], m: ['CNC59 OP4', 'MC30 OP5', 'MC42 OP3', 'CNC60 OP2'], top: 'LINE OUT' },
  { cell: 'C2', x: 748, rows: [238, 319], m: ['MC52 OP5', 'CNC39 OP4', 'CNC40 OP2', 'MC56 OP3'], top: 'LINE OUT' },
  { cell: 'C7', x: 500, rows: [433, 513], m: ['CNC48 OP2', 'MC58 OP3', 'MC28 OP5', 'CNC47 OP4'], top: 'LINE IN' },
  { cell: 'C3', x: 748, rows: [433, 513], m: ['MC59 OP3', 'CNC44 OP2', 'CNC46 OP4', 'MC57 OP5'], top: 'LINE IN' },
  { cell: 'C8', x: 500, rows: [628, 708], m: ['CNC50 OP4', 'MC55 OP5', 'MC46 OP3', 'CNC49 OP2'], top: 'LINE OUT' },
  { cell: 'C4', x: 748, rows: [628, 708], m: ['MC51 OP5', 'CNC43 OP4', 'CNC45 OP2', 'MC54 OP3'], top: 'LINE OUT' },
];

const machineType = (label: string) => (label.startsWith('CNC') ? 'cnc' : 'mc');

function planItems() {
  const items: Record<string, unknown>[] = [];
  for (const c of CELLS) {
    items.push({ name: c.cell, type: 'cell', x: c.x, z: (c.rows[0] + c.rows[1]) / 2 });
    c.m.forEach((label, index) => {
      const left = index % 2 === 0;
      items.push({
        name: label,
        type: machineType(label),
        x: c.x + (left ? -52 : 52),
        z: c.rows[index < 2 ? 0 : 1],
        // Fronts face the robot between them.
        rotation: left ? 90 : -90,
      });
    });
    c.rows.forEach((z, row) =>
      items.push({ name: `${c.cell} Robot ${row + 1}`, type: 'robot', x: c.x, z, rotation: row ? 90 : -90 }),
    );
    const bottom = c.top === 'LINE IN' ? 'LINE OUT' : 'LINE IN';
    items.push({ name: c.top, type: 'line', x: c.x, z: c.rows[0] - 30, rotation: 90, label: true });
    items.push({ name: bottom, type: 'line', x: c.x, z: c.rows[1] + 30, rotation: 90, label: true });
  }
  for (const [name, x, z] of [
    ['MC110 OP1', 48, 45],
    ['MC109 OP1', 152, 45],
    ['MC31 OP1', 273, 45],
    ['MC112 OP1', 48, 126],
    ['MC111 OP1', 152, 126],
  ] as const)
    items.push({ name, type: 'mc', x, z });
  items.push({ name: 'Bàn gá hàng', type: 'fixture', x: 216, z: 132 });
  items.push({ name: 'MĐĐN', type: 'gauge', x: 269, z: 132 });
  return items;
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService, { strict: false });
  const agent = app.get(DesignerAgentService, { strict: false });
  const screens = app.get(ScreensService, { strict: false });
  const user = await resolveUser(prisma);
  const project = await resolveProject(prisma, user.id);
  const old = await prisma.screen.findFirst({ where: { projectId: project.id, name: SCREEN_NAME } });
  const screen =
    old ??
    (await prisma.screen.create({
      data: { projectId: project.id, name: SCREEN_NAME, type: 'PAGE', width: 1920, height: 1080 },
    }));
  const { draft, tools } = await (
    agent as unknown as { proposals: { agentWorkspace(id: string): Promise<{ draft: { document: { widgets: unknown[] } }; tools: never }> } }
  ).proposals.agentWorkspace(screen.id);
  draft.document.widgets = [];

  const added = (await runTool(
    'add_widgets',
    {
      widgets: [
        {
          ref: 'title', type: 'TEXT', name: 'Tiêu đề', x: 24, y: 16, width: 1872, height: 56,
          config: { text: 'SƠ ĐỒ MÁY CHUYỀN A2410028', fontSize: 30, fontWeight: 'bold', color: '#9a3412', backgroundColor: '#ffedd5', textAlign: 'center' },
        },
        {
          ref: 'legend', type: 'TEXT', name: 'Chú thích', x: 24, y: 80, width: 1872, height: 32,
          config: { text: '■ Máy tiện CNC (xanh dương)   ■ Máy phay MC (xanh lá)   ■ Robot lắp đặt hàng (vàng)   ■ Bàn gá hàng, máy đo độ nghiêng (xám)', fontSize: 16, color: '#374151', textAlign: 'center' },
        },
        {
          ref: 'scene', type: 'MODEL_3D', name: 'Sơ đồ 3D', x: 24, y: 120, width: 1872, height: 940,
          config: { showGrid: false, allowOrbit: true, background: '#f8fafc' },
        },
      ],
    },
    tools,
  )) as { ids: Record<string, string> } & Record<string, unknown>;
  const sceneId = added.ids?.scene ?? (added as { refs?: Record<string, string> }).refs?.scene;
  if (!sceneId) throw new Error(`no scene id: ${JSON.stringify(added)}`);

  const cnc = await runTool('generate_equipment_model', { kind: 'custom', name: 'CNC VMC xanh duong', parts: vmcParts('#2563eb') }, tools);
  const mc = await runTool('generate_equipment_model', { kind: 'custom', name: 'MC VMC xanh la', parts: vmcParts('#16a34a') }, tools);
  const robot = await runTool('generate_equipment_model', { kind: 'robot_arm', name: 'Robot lap dat hang', params: { reach: 1.3, color: '#eab308' } }, tools);
  console.log('models', [cnc, mc, robot].map((m) => (m as { model: string; sizeMetres: number[] }).model + ' ' + (m as { sizeMetres: number[] }).sizeMetres.join('x')));

  const layout = await runTool(
    'layout_model_scene',
    {
      widgetId: sceneId,
      metersPerUnit: 0.045,
      types: [
        { type: 'cnc', model: (cnc as { model: string }).model, unit: 'm' },
        { type: 'mc', model: (mc as { model: string }).model, unit: 'm' },
        { type: 'robot', model: (robot as { model: string }).model, unit: 'm', label: false },
        { type: 'line', shape: 'conveyor', footprint: [1.3, 0.7], height: 0.8, color: '#64748b' },
        { type: 'cell', shape: 'box', footprint: [8.4, 6.9], height: 0.03, color: '#f1f5f9' },
        { type: 'fixture', shape: 'box', footprint: [2.8, 1.5], height: 0.9, color: '#9ca3af' },
        { type: 'gauge', shape: 'box', footprint: [1.7, 1.5], height: 1.4, color: '#6b7280' },
      ],
      items: planItems(),
    },
    tools,
  );
  console.log('layout', JSON.stringify(layout));
  // Plan view tilted 60°, floor grey so the white machine bodies stand out.
  const scene = (draft as unknown as { widget(id: string): { config: Record<string, unknown> } }).widget(sceneId);
  for (const object of scene.config.objects as { id: string; color?: string }[])
    if (object.id === 'lyfloor') object.color = '#64748b';
  scene.config.camera = { position: [0, 39, 24], target: [0, 0, 2] };

  await screens.saveDesign(screen.id, draft.document as never, { userId: user.id });
  console.log(`screen ${screen.id} (${SCREEN_NAME}) in project ${project.name}`);
  await app.close();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
