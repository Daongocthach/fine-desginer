import type { PrismaService } from '../../../database/prisma.service';
import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import type { ModelLibrary } from './model-layout-tools';
import { PROJECT_ID, SCREEN_ID, fakePrisma } from './testing/agent-fixtures';

const ROBOT_URL = `/uploads/projects/${PROJECT_ID}/assets/robot.glb`;

/** Z-up robot in millimetres, its base 600 mm off the file origin along X. */
const LIBRARY: ModelLibrary = {
  describe: (ref) =>
    Promise.resolve(
      ref === 'robot.glb'
        ? {
            name: 'robot.glb',
            url: ROBOT_URL,
            format: 'glb',
            bounds: { min: [100, -300, 0], max: [1100, 300, 2000] },
          }
        : undefined,
    ),
  names: () => Promise.resolve(['robot.glb', 'cnc.glb']),
};

function setup(
  objects: unknown[] = [],
  type = 'MODEL_3D',
  library: ModelLibrary = LIBRARY,
) {
  const draft = new AgentDraft(
    {
      screen: { name: 'Main' },
      widgets: [
        {
          id: 'm3d',
          name: 'Line3D',
          type,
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
          config: { objects },
          bindings: [],
          actions: [],
        },
      ],
    },
    { id: SCREEN_ID, projectId: PROJECT_ID, width: 1280, height: 720 },
  );
  const tools = createToolContext(
    fakePrisma([]) as unknown as PrismaService,
    draft,
    { modelLibrary: library },
  );
  const objectsOf = () =>
    draft.widget('m3d').config?.objects as Record<string, unknown>[];
  const labelsOf = () =>
    draft.widget('m3d').config?.labels as Record<string, unknown>[];
  return { tools, draft, objectsOf, labelsOf };
}

describe('layout_model_scene', () => {
  it('lays out boxes and conveyors from image pixels, centred on a floor', async () => {
    const { tools, objectsOf, labelsOf } = setup();
    const result = (await runTool(
      'layout_model_scene',
      {
        widgetId: 'm3d',
        metersPerUnit: 0.05,
        types: [
          { type: 'CNC', footprint: [2, 2], height: 2.2, color: '#93c5fd' },
          { type: 'Line', shape: 'conveyor', footprint: [3, 0.6] },
        ],
        items: [
          { name: 'CNC56 OP2', type: 'CNC', x: 100, z: 100 },
          { name: 'CNC55 OP4', type: 'cnc', x: 200, z: 100, rotation: 90 },
          { name: 'LINE IN', type: 'Line', x: 150, z: 60 },
        ],
      },
      tools,
    )) as { placed: number; sizeMetres: number[]; labels: number };
    expect(result.placed).toBe(3);
    // Machines get name labels, the conveyor does not.
    expect(result.labels).toBe(2);
    expect(labelsOf()).toEqual([
      { id: 'ly1', part: 'obj:ly1' },
      { id: 'ly2', part: 'obj:ly2' },
    ]);
    // Footprints span x 4..11 m and z 2.7..6 m; plus 1 m around.
    expect(result.sizeMetres).toEqual([9, 5.3]);
    const [floor, first, second, line] = objectsOf();
    expect(floor).toMatchObject({
      id: 'lyfloor',
      kind: 'box',
      size: [9, 0.05, 5.3],
    });
    expect(first).toMatchObject({
      id: 'ly1',
      name: 'CNC56 OP2',
      kind: 'box',
      color: '#93c5fd',
      position: [-2.5, 1.1, 0.65],
      size: [2, 2.2, 2],
    });
    expect(second).toMatchObject({
      position: [2.5, 1.1, 0.65],
      rotation: [0, 90, 0],
    });
    expect(line).toMatchObject({
      id: 'ly3',
      kind: 'conveyor',
      position: [0, 0, -1.35],
      size: [3, 0.8, 0.6],
    });
  });

  it('stands an upright, scaled copy of a project model on each spot', async () => {
    const { tools, objectsOf } = setup();
    const result = (await runTool(
      'layout_model_scene',
      {
        widgetId: 'm3d',
        floor: false,
        types: [
          { type: 'Robot', model: 'robot.glb', upAxis: 'Z', label: false },
        ],
        items: [{ name: 'R1', type: 'Robot', x: 0, z: 0, rotation: 90 }],
      },
      tools,
    )) as { types: Record<string, unknown>[] };
    // 2000 file units tall: taken as millimetres.
    expect(result.types[0]).toMatchObject({
      model: 'robot.glb',
      scale: 0.001,
      footprintMetres: [1, 0.6],
    });
    expect(objectsOf()).toEqual([
      {
        id: 'ly1',
        name: 'R1',
        kind: 'model',
        url: ROBOT_URL,
        format: 'glb',
        size: [0.001, 0.001, 0.001],
        // The base centre (0.6 m along X) turned a quarter around Y lands on -Z.
        position: [0, 0, 0.6],
        // Z up turned onto Y, then the yaw: Rx(-90)·Rz(90) in XYZ order.
        rotation: [-90, 0, 90],
      },
    ]);
  });

  it('replaces its previous layout and keeps objects added by hand', async () => {
    const { tools, draft, objectsOf, labelsOf } = setup([
      { id: 'o1', kind: 'box', name: 'Mine' },
      { id: 'ly7', kind: 'box', name: 'Old' },
    ]);
    draft.widget('m3d').config!.labels = [
      { id: 'l1', part: 'obj:o1' },
      { id: 'ly7', part: 'obj:ly7' },
    ];
    await runTool(
      'layout_model_scene',
      {
        widgetId: 'm3d',
        floor: false,
        types: [{ type: 'MC' }],
        items: [{ name: 'MC29', type: 'MC', x: 1, z: 1 }],
      },
      tools,
    );
    expect(objectsOf().map((object) => object.id)).toEqual(['o1', 'ly1']);
    expect(labelsOf().map((label) => label.id)).toEqual(['l1', 'ly1']);
  });

  it('names the project models when the requested one is missing', async () => {
    const { tools } = setup();
    await expect(
      runTool(
        'layout_model_scene',
        {
          widgetId: 'm3d',
          types: [{ type: 'CNC', model: 'lathe.glb' }],
          items: [{ name: 'CNC1', type: 'CNC', x: 0, z: 0 }],
        },
        tools,
      ),
    ).rejects.toThrow('Có: robot.glb, cnc.glb');
  });

  it('reports every bad item and changes nothing', async () => {
    const { tools, objectsOf } = setup();
    await expect(
      runTool(
        'layout_model_scene',
        {
          widgetId: 'm3d',
          types: [{ type: 'CNC' }],
          items: [
            { name: 'A', type: 'Lathe', x: 0, z: 0 },
            { name: 'B', type: 'CNC', x: 1 },
          ],
        },
        tools,
      ),
    ).rejects.toThrow(/items\[0\].*Lathe.*items\[1\].*"z"/);
    expect(objectsOf()).toEqual([]);
  });

  it('only lays out MODEL_3D widgets', async () => {
    const { tools } = setup([], 'TEXT');
    await expect(
      runTool(
        'layout_model_scene',
        {
          widgetId: 'm3d',
          types: [{ type: 'CNC' }],
          items: [{ name: 'A', type: 'CNC', x: 0, z: 0 }],
        },
        tools,
      ),
    ).rejects.toThrow('không phải MODEL_3D');
  });

  it('puts the signals and ports of generated equipment on its objects', async () => {
    const url = `/uploads/projects/${PROJECT_ID}/assets/tank.glb`;
    const { tools, objectsOf } = setup([], 'MODEL_3D', {
      describe: () =>
        Promise.resolve({
          name: 'tank.glb',
          url,
          format: 'glb',
          bounds: { min: [-1, 0, -1], max: [1, 4, 1] },
        }),
      names: () => Promise.resolve(['tank.glb']),
      equipment: (ref) =>
        Promise.resolve(
          ref === url ? { kind: 'tank', params: { diameter: 2 } } : undefined,
        ),
    });
    const result = (await runTool(
      'layout_model_scene',
      {
        widgetId: 'm3d',
        floor: false,
        types: [{ type: 'Tank', model: 'tank.glb', unit: 'm' }],
        items: [{ name: 'T1', type: 'Tank', x: 0, z: 0 }],
      },
      tools,
    )) as { types: { signals?: string[] }[] };
    const [tank] = objectsOf();
    expect(tank).toMatchObject({
      id: 'ly1',
      kind: 'model',
      equipment: { kind: 'tank', params: { diameter: 2, head: 'dished' } },
      signals: [{ key: 'level', kind: 'level', part: 'Liquid' }],
    });
    expect((tank.ports as { name: string }[]).map((port) => port.name)).toEqual(
      ['top', 'outlet', 'inlet'],
    );
    expect(result.types[0].signals).toEqual(['level (level)']);
  });
});
