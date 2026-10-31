import type { PrismaService } from '../../../database/prisma.service';
import type { JointDetection } from '../../hmi/model-joints';
import type { ModelPart } from '../../hmi/model-parts';
import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import { PROJECT_ID, SCREEN_ID, fakePrisma } from './testing/agent-fixtures';

const MODEL_URL = `/uploads/projects/${PROJECT_ID}/assets/robot.glb`;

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
  part('0', 'Robot', [
    part('0/0', 'Base'),
    part('0/1', 'Link1'),
    part('0/2', 'Link2'),
    part('0/3', 'Cover'),
  ]),
];

const DETECTION: JointDetection = {
  bases: ['0/0'],
  joints: [
    {
      part: '0/1',
      parent: '0/0',
      pivot: [0, 0, 0.5],
      axis: [0, 0, 1],
      radius: 0.12,
      score: 0.01,
    },
    {
      part: '0/2',
      parent: '0/1',
      pivot: [0, 0.1, 0.9],
      axis: [0, 0.6, 0.8],
      radius: 0.09,
      score: 0.004,
    },
  ],
  unlinked: ['0/3'],
};

function setup() {
  const prisma = fakePrisma([]);
  const draft = new AgentDraft(
    {
      screen: { name: 'Main' },
      widgets: [
        {
          id: 'm3d',
          name: 'Robot3D',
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
          config: {
            modelUrl: MODEL_URL,
            parts: { '0/1': { color: '#ff0000' } },
          },
          bindings: [],
          actions: [],
        },
      ],
    },
    { id: SCREEN_ID, projectId: PROJECT_ID, width: 1280, height: 720 },
  );
  const calls: { ref: string; parts: string[]; base?: string }[] = [];
  const tools = createToolContext(prisma as unknown as PrismaService, draft, {
    modelParts: (ref) =>
      Promise.resolve(
        ref === MODEL_URL
          ? { id: 'a', name: 'robot.glb', url: MODEL_URL, parts: PARTS }
          : undefined,
      ),
    modelJoints: (ref, parts, base) => {
      calls.push({ ref, parts, base });
      return Promise.resolve(DETECTION);
    },
  });
  const partsOf = () =>
    draft.widget('m3d').config?.parts as Record<
      string,
      Record<string, unknown>
    >;
  return { tools, calls, partsOf };
}

describe('model joint tools', () => {
  it('detects joints of an assembly and writes parent, pivot and axis', async () => {
    const { tools, calls, partsOf } = setup();
    const result = (await runTool(
      'detect_model_joints',
      { widgetId: 'm3d', parts: ['Robot'], base: 'Base' },
      tools,
    )) as {
      joints: { part: string; parent: string; radiusMm: number }[];
      unlinked: string[];
    };
    expect(calls).toEqual([{ ref: MODEL_URL, parts: ['0'], base: '0/0' }]);
    expect(result.joints).toEqual([
      expect.objectContaining({
        part: 'Link1 (0/1)',
        parent: 'Base (0/0)',
        radiusMm: 120,
      }),
      expect.objectContaining({
        part: 'Link2 (0/2)',
        parent: 'Link1 (0/1)',
        radiusMm: 90,
      }),
    ]);
    expect(result.unlinked).toEqual(['Cover (0/3)']);
    expect(partsOf()).toEqual({
      '0/1': {
        color: '#ff0000',
        parent: '0/0',
        pivot: [0, 0, 0.5],
        axis: [0, 0, 1],
      },
      '0/2': { parent: '0/1', pivot: [0, 0.1, 0.9], axis: [0, 0.6, 0.8] },
    });
  });

  it('sets joints by hand, normalising vector axes and clearing with null', async () => {
    const { tools, partsOf } = setup();
    await runTool(
      'set_part_joints',
      {
        widgetId: 'm3d',
        joints: [
          {
            part: 'Link2',
            parent: 'Link1',
            pivot: [1, 2, 3],
            axis: [0, 3, 4],
            limits: [-90, 90],
          },
          { part: '0/1', axis: 'y' },
        ],
      },
      tools,
    );
    expect(partsOf()).toEqual({
      '0/1': { color: '#ff0000' },
      '0/2': {
        parent: '0/1',
        pivot: [1, 2, 3],
        axis: [0, 0.6, 0.8],
        limits: [-90, 90],
      },
    });
    await runTool(
      'set_part_joints',
      {
        widgetId: 'm3d',
        joints: [{ part: 'Link2', parent: null, limits: null }],
      },
      tools,
    );
    expect(partsOf()['0/2']).toEqual({ pivot: [1, 2, 3], axis: [0, 0.6, 0.8] });
  });

  it('rejects the whole list when one joint is invalid', async () => {
    const { tools, partsOf } = setup();
    await expect(
      runTool(
        'set_part_joints',
        {
          widgetId: 'm3d',
          joints: [
            { part: 'Link1', axis: 'x' },
            { part: 'Robot', parent: 'Link1' },
          ],
        },
        tools,
      ),
    ).rejects.toThrow(/joints\[1\]/);
    expect(partsOf()).toEqual({ '0/1': { color: '#ff0000' } });
  });
});
