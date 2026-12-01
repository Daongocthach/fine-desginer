import type { PrismaService } from '../../../database/prisma.service';
import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import type { ModelGenerator } from './model-generate-tools';
import { PROJECT_ID, SCREEN_ID, fakePrisma } from './testing/agent-fixtures';

function setup(config: Record<string, unknown> = {}) {
  const draft = new AgentDraft(
    {
      screen: { name: 'Main' },
      widgets: [
        {
          id: 'm3d',
          name: 'Plant3D',
          type: 'MODEL_3D',
          position: {
            x: 0,
            y: 0,
            width: 800,
            height: 500,
            rotation: 0,
            zIndex: 0,
          },
          visible: true,
          locked: false,
          config,
          bindings: [
            { property: 'part_0_1_spin', tagId: 't1' },
            { property: 'visible', tagId: 't2' },
          ],
          actions: [],
        },
      ],
    },
    { id: SCREEN_ID, projectId: PROJECT_ID, width: 1280, height: 720 },
  );
  const saved: { name: string; bytes: number }[] = [];
  const generateModel: ModelGenerator = (name, glb) => {
    saved.push({ name, bytes: glb.byteLength });
    return Promise.resolve({
      name: `${name}.glb`,
      url: `/uploads/projects/${PROJECT_ID}/assets/gen-${saved.length}.glb`,
      reused: false,
    });
  };
  const tools = createToolContext(
    fakePrisma([]) as unknown as PrismaService,
    draft,
    { generateModel },
  );
  return { draft, tools, saved };
}

describe('generate_equipment_model', () => {
  it('saves the model and shows it in the widget with its joints set', async () => {
    const { draft, tools, saved } = setup({
      modelUrl: '/old.glb',
      parts: { '0/3': { color: '#f00' } },
      labels: [
        { id: 'a', part: '0/3' },
        { id: 'b', part: 'obj:ly1' },
      ],
    });
    const result = (await runTool(
      'generate_equipment_model',
      {
        kind: 'robot_arm',
        name: 'Robot R1',
        params: { reach: 2 },
        widgetId: 'm3d',
      },
      tools,
    )) as Record<string, unknown>;
    expect(saved).toEqual([{ name: 'Robot R1', bytes: expect.any(Number) }]);
    expect(result).toMatchObject({ model: 'Robot R1.glb', widget: 'Plant3D' });
    expect(result.warning).toMatch(/1 binding/);
    const widget = draft.widget('m3d');
    const config = widget.config as Record<string, unknown>;
    expect(config).toMatchObject({
      modelUrl: expect.stringContaining('gen-1.glb'),
      modelFormat: 'glb',
      upAxis: 'Y',
    });
    expect(config.labels).toEqual([{ id: 'b', part: 'obj:ly1' }]);
    expect(widget.bindings).toEqual([{ property: 'visible', tagId: 't2' }]);
    // Old part styles are gone; each moving link has its pivot and axis.
    const parts = config.parts as Record<string, Record<string, unknown>>;
    expect(parts['0/3']).toBeUndefined();
    const motions = result.motions as { part: string }[];
    expect(motions.map((motion) => motion.part)).toEqual([
      'Turret',
      'LowerArm',
      'UpperArm',
      'Wrist',
      'Tool',
    ]);
    const keyOf = (name: string) =>
      (result.parts as { name: string; key: string }[]).find(
        (part) => part.name === name,
      )!.key;
    expect(parts[keyOf('LowerArm')]).toMatchObject({
      axis: 'z',
      limits: [-90, 90],
      pivot: expect.any(Array),
    });
    // The default axis (y) is left out, as the designer writes it.
    expect(parts[keyOf('Turret')].axis).toBeUndefined();
  });

  it('returns a model name for layouts when no widget is given', async () => {
    const { tools, draft } = setup();
    const result = (await runTool(
      'generate_equipment_model',
      { kind: 'pump' },
      tools,
    )) as Record<string, unknown>;
    expect(result.model).toMatch(/^pump \d/);
    expect(result.next).toMatch(/layout_model_scene/);
    expect(
      (draft.widget('m3d').config as Record<string, unknown>).modelUrl,
    ).toBeUndefined();
  });

  it('explains wrong params without saving anything', async () => {
    const { tools, saved } = setup();
    await expect(
      runTool(
        'generate_equipment_model',
        { kind: 'tank', params: { size: 3 } },
        tools,
      ),
    ).rejects.toThrow(/Có: diameter/);
    expect(saved).toEqual([]);
  });
});
