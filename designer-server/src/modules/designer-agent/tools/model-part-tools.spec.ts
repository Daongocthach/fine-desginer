import type { PrismaService } from '../../../database/prisma.service';
import type { ModelPart } from '../../hmi/model-parts';
import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import {
  DATASOURCE_ID,
  PROJECT_ID,
  SCREEN_ID,
  fakePrisma,
  tag,
} from './testing/agent-fixtures';

const SIMULATOR_ID = '00000000-0000-4000-8000-0000000000ff';
const MOTOR_RUN = '10000000-0000-4000-8000-000000000011';
const MODEL_URL = `/uploads/projects/${PROJECT_ID}/assets/line.glb`;

const part = (
  key: string,
  name: string,
  children: ModelPart[] = [],
): ModelPart => ({
  key,
  name,
  isMesh: !children.length,
  children,
});

const PARTS: ModelPart[] = [
  part('0', 'Line', [
    part('0/0', 'Motor M1'),
    part('0/1', 'Fan'),
    part('0/2', 'Valve V1'),
    part('0/3', 'Valve V1'),
  ]),
];

function setup(options: { simulators?: number; explicitTags?: boolean } = {}) {
  const prisma = fakePrisma([tag(MOTOR_RUN, 'M1_Run')]);
  const sources = [
    { id: DATASOURCE_ID, name: 'PLC', type: 'OPC_UA' },
    ...Array.from({ length: options.simulators ?? 1 }, (_, index) => ({
      id: index ? `${SIMULATOR_ID.slice(0, -1)}${index}` : SIMULATOR_ID,
      name: `Sim${index + 1}`,
      type: 'SIMULATOR',
    })),
  ];
  prisma.datasource.findMany = () => Promise.resolve(sources as never);
  const draft = new AgentDraft(
    {
      screen: { name: 'Main' },
      widgets: [
        {
          id: 'm3d',
          name: 'Line3D',
          type: 'MODEL_3D',
          position: {
            x: 0,
            y: 0,
            width: 480,
            height: 360,
            rotation: 0,
            zIndex: 0,
          },
          visible: true,
          locked: false,
          config: { modelUrl: MODEL_URL },
          bindings: [],
          actions: [],
        },
      ],
    },
    { id: SCREEN_ID, projectId: PROJECT_ID, width: 1280, height: 720 },
  );
  const lookups: string[] = [];
  const tools = createToolContext(prisma as unknown as PrismaService, draft, {
    explicitTags: options.explicitTags,
    modelParts: (ref) => {
      lookups.push(ref);
      return Promise.resolve(
        ref === MODEL_URL
          ? { id: 'a', name: 'line.glb', url: MODEL_URL, parts: PARTS }
          : undefined,
      );
    },
  });
  return { draft, tools, lookups };
}

describe('model part tools', () => {
  it('lists the parts of a MODEL_3D widget with their paths', async () => {
    const { tools, lookups } = setup();
    const result = (await runTool(
      'inspect_model_parts',
      { widgetId: 'm3d', query: 'valve' },
      tools,
    )) as {
      partCount: number;
      parts: { key: string; path?: string }[];
    };
    expect(result.partCount).toBe(5);
    expect(result.parts).toEqual([
      { key: '0/2', name: 'Valve V1', path: 'Line / Valve V1', mesh: true },
      { key: '0/3', name: 'Valve V1', path: 'Line / Valve V1', mesh: true },
    ]);
    await runTool('inspect_model_parts', { widgetId: 'm3d' }, tools);
    expect(lookups).toEqual([MODEL_URL]);
  });

  it('binds a named tag to a part, by name or by key, with value rules', async () => {
    const { draft, tools } = setup({ explicitTags: true });
    await runTool(
      'bind_tags',
      {
        bindings: [
          {
            widgetId: 'm3d',
            part: 'motor m1',
            property: 'spin',
            tag: 'M1_Run',
            rules: [{ op: '==', value: true, result: 120 }],
            defaultResult: 0,
          },
          { widgetId: 'm3d', property: 'part_0_1_color', tag: 'M1_Run' },
          { widgetId: 'm3d', property: 'visible', tag: 'M1_Run' },
        ],
      },
      tools,
    );
    expect(draft.widget('m3d').bindings).toEqual([
      {
        tagId: MOTOR_RUN,
        property: 'part_0_0_spin',
        bindingType: 'READ',
        config: {
          rules: [{ op: '==', value: true, result: 120 }],
          defaultResult: 0,
        },
      },
      {
        tagId: MOTOR_RUN,
        property: 'part_0_1_color',
        bindingType: 'READ',
        config: {},
      },
      {
        tagId: MOTOR_RUN,
        property: 'visible',
        bindingType: 'READ',
        config: {},
      },
    ]);
  });

  it('refuses ambiguous, unknown and unbindable parts', async () => {
    const { tools } = setup();
    const bind = (item: object) =>
      runTool(
        'bind_tags',
        { bindings: [{ widgetId: 'm3d', tag: 'M1_Run', ...item }] },
        tools,
      );
    await expect(bind({ part: 'Valve V1', property: 'color' })).rejects.toThrow(
      'Có 2 part tên "Valve V1"',
    );
    await expect(bind({ part: 'Pump', property: 'color' })).rejects.toThrow(
      'Không có part "Pump"',
    );
    await expect(bind({ part: '0/0', property: 'speed' })).rejects.toThrow(
      'Part chỉ gắn được',
    );
    await expect(bind({ property: 'spin' })).rejects.toThrow(
      'MODEL_3D gắn tag theo part',
    );
  });

  it('creates SIMULATOR tags for named parts and binds them, also in chat', async () => {
    const { draft, tools } = setup({ explicitTags: true });
    const result = await runTool(
      'simulate_model_parts',
      {
        widgetId: 'm3d',
        parts: [
          {
            part: 'Motor M1',
            property: 'spin',
            tagName: 'M1_Speed',
            simulation: { mode: 'sine', min: 0, max: 360, periodMs: 8000 },
          },
          {
            part: '0/2',
            property: 'color',
            tagName: 'V1_Open',
            simulation: { mode: 'toggle', periodMs: 4000 },
          },
        ],
      },
      tools,
    );
    expect(result).toEqual({
      datasource: 'Sim1',
      created: [
        { tag: 'M1_Speed', property: 'part_0_0_spin' },
        { tag: 'V1_Open', property: 'part_0_2_color' },
      ],
    });
    expect(
      draft.tagOperations.map(
        (operation) => operation.type === 'CREATE_TAG' && operation.tag,
      ),
    ).toEqual([
      {
        datasourceId: SIMULATOR_ID,
        name: 'M1_Speed',
        address: 'M1_Speed',
        dataType: 'FLOAT',
        access: 'READ',
        unit: 'deg/s',
        metadata: {
          simulation: { mode: 'sine', min: 0, max: 360, periodMs: 8000 },
        },
      },
      {
        datasourceId: SIMULATOR_ID,
        name: 'V1_Open',
        address: 'V1_Open',
        dataType: 'BOOL',
        access: 'READ',
        metadata: { simulation: { mode: 'toggle', periodMs: 4000 } },
      },
    ]);
    const [speed, open] = draft.widget('m3d').bindings ?? [];
    expect(speed).toMatchObject({ property: 'part_0_0_spin', config: {} });
    expect(open).toMatchObject({
      property: 'part_0_2_color',
      config: {
        rules: [{ op: '==', value: true, result: '#16a34a' }],
        defaultResult: '#9ca3af',
      },
    });
    expect(draft.pendingTags.get(open.tagId)).toMatchObject({
      name: 'V1_Open',
    });
  });

  it('simulates travel along an axis with a motion time', async () => {
    const { draft, tools } = setup();
    await runTool(
      'simulate_model_parts',
      {
        widgetId: 'm3d',
        parts: [
          {
            part: 'Fan',
            property: 'move',
            axis: 'x',
            motionTime: 0.8,
            tagName: 'Cyl_Stroke',
            simulation: { mode: 'sine', min: 0, max: 30, periodMs: 6000 },
          },
        ],
      },
      tools,
    );
    const operation = draft.tagOperations[0];
    expect(operation.type === 'CREATE_TAG' && operation.tag).toMatchObject({
      dataType: 'FLOAT',
      unit: '%',
    });
    const widget = draft.widget('m3d');
    const [binding] = widget.bindings ?? [];
    expect(binding.property).toMatch(/^part_[\d_]+_move$/);
    const key = binding.property.slice(5, -5).replaceAll('_', '/');
    expect(widget.config?.parts).toEqual({
      [key]: { axis: 'x', motionTime: 0.8 },
    });
    await expect(
      runTool(
        'simulate_model_parts',
        {
          widgetId: 'm3d',
          parts: [
            {
              part: 'Fan',
              property: 'angle',
              axis: 'w',
              tagName: 'Fan_Tilt',
              simulation: { mode: 'constant', value: 10 },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('"axis"');
  });

  it('needs exactly one simulator connection unless one is named', async () => {
    const item = {
      widgetId: 'm3d',
      parts: [
        {
          part: 'Fan',
          property: 'spin',
          tagName: 'Fan_Speed',
          simulation: { mode: 'constant', value: 90 },
        },
      ],
    };
    await expect(
      runTool('simulate_model_parts', item, setup({ simulators: 0 }).tools),
    ).rejects.toThrow('chưa có kết nối SIMULATOR');
    await expect(
      runTool('simulate_model_parts', item, setup({ simulators: 2 }).tools),
    ).rejects.toThrow('2 kết nối SIMULATOR');
    await expect(
      runTool(
        'simulate_model_parts',
        { ...item, datasourceId: 'Sim2' },
        setup({ simulators: 2 }).tools,
      ),
    ).resolves.toMatchObject({ datasource: 'Sim2' });
    const { draft, tools } = setup();
    await expect(
      runTool(
        'simulate_model_parts',
        {
          ...item,
          parts: [{ ...item.parts[0], simulation: { mode: 'random' } }],
        },
        tools,
      ),
    ).rejects.toThrow('"mode" phải là một trong');
    expect(draft.tagOperations).toEqual([]);
  });

  it('accepts a simulation on create_tags only for simulator connections', async () => {
    const { draft, tools } = setup();
    await runTool(
      'create_tags',
      {
        tags: [
          {
            datasourceId: SIMULATOR_ID,
            name: 'Level',
            address: 'Level',
            dataType: 'FLOAT',
            simulation: { mode: 'sawtooth', max: 100 },
          },
        ],
      },
      tools,
    );
    expect(draft.tagOperations[0]).toMatchObject({
      tag: { metadata: { simulation: { mode: 'sawtooth', max: 100 } } },
    });
    await expect(
      runTool(
        'create_tags',
        {
          tags: [
            {
              datasourceId: DATASOURCE_ID,
              name: 'X',
              address: 'X',
              dataType: 'FLOAT',
              simulation: { mode: 'sine' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('simulation chỉ dùng cho kết nối SIMULATOR');
  });

  describe('mock_model_parts', () => {
    it('writes tag-free sample motion without creating tags', async () => {
      const { draft, tools } = setup();
      await runTool(
        'mock_model_parts',
        {
          widgetId: 'm3d',
          parts: [
            { part: 'Motor M1', spin: 180 },
            {
              part: '0/2',
              angle: { max: 90, period: 4 },
              axis: 'x',
              blink: true,
            },
          ],
        },
        tools,
      );
      expect(draft.widget('m3d').config?.parts).toEqual({
        '0/0': { mock: { spin: 180 } },
        '0/2': {
          axis: 'x',
          mock: { angle: { min: 0, max: 90, period: 4 }, blink: true },
        },
      });
      expect(draft.widget('m3d').bindings).toEqual([]);
    });

    it('clears sample motion and rejects bad items as a whole', async () => {
      const { draft, tools } = setup();
      await runTool(
        'mock_model_parts',
        { widgetId: 'm3d', parts: [{ part: 'Fan', spin: 90 }] },
        tools,
      );
      await expect(
        runTool(
          'mock_model_parts',
          {
            widgetId: 'm3d',
            parts: [
              { part: 'Fan', clear: true },
              { part: 'Motor M1', move: { min: 5, max: 5, period: 2 } },
            ],
          },
          tools,
        ),
      ).rejects.toThrow('parts[1]');
      expect(draft.widget('m3d').config?.parts).toEqual({
        '0/1': { mock: { spin: 90 } },
      });
      await runTool(
        'mock_model_parts',
        { widgetId: 'm3d', parts: [{ part: 'Fan', clear: true }] },
        tools,
      );
      expect(draft.widget('m3d').config?.parts).toEqual({});
    });
  });
});
