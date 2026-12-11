import type { PrismaService } from '../../../database/prisma.service';
import { AgentProposalValidator } from '../agent-proposal-validator';
import { AgentDraft } from './agent-draft';
import { createToolContext, runTool } from './agent-tools';
import {
  objectBindingError,
  objectBindingProperty,
  parseObjectBindingProperty,
} from './model-object-bindings';
import {
  PROJECT_ID,
  SCREEN_ID,
  fakePrisma,
  tag,
} from './testing/agent-fixtures';

const TANK_LEVEL = '10000000-0000-4000-8000-000000000021';

const OBJECTS = [
  { id: 'lyfloor', name: 'Floor', kind: 'box' },
  {
    id: 'ly1',
    name: 'T1',
    kind: 'model',
    equipment: { kind: 'tank', params: {} },
    signals: [{ key: 'level', kind: 'level', part: 'Liquid' }],
  },
];

const widget = (bindings: { property: string; tagId: string }[] = []) => ({
  id: 'm3d',
  name: 'Plant3D',
  type: 'MODEL_3D',
  position: { x: 0, y: 0, width: 400, height: 300, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config: { objects: OBJECTS },
  bindings: bindings.map((binding) => ({
    ...binding,
    bindingType: 'READ' as const,
  })),
  actions: [],
});

describe('MODEL_3D object bindings', () => {
  it('parses obj_<id>_<key> and checks it against the scene objects', () => {
    expect(parseObjectBindingProperty('obj_ly1_level')).toEqual({
      id: 'ly1',
      key: 'level',
    });
    expect(parseObjectBindingProperty('obj_LY1_level')).toBeUndefined();
    expect(parseObjectBindingProperty('obj_ly_1_level')).toBeUndefined();
    const config = { objects: OBJECTS };
    expect(objectBindingError(config, 'obj_ly1_level')).toBeUndefined();
    expect(objectBindingError(config, 'obj_ly1_blink')).toBeUndefined();
    expect(objectBindingError(config, 'obj_ly1_red')).toBe(
      'Vật ly1 không có "red"; gắn được: color, visible, blink, speed, level.',
    );
    expect(objectBindingError(config, 'obj_ly9_color')).toBe(
      'Không có vật "ly9" trong scene. Có: lyfloor (Floor), ly1 (T1).',
    );
    // Without objects in the config only the form is checked.
    expect(objectBindingError({}, 'obj_x1_anything')).toBeUndefined();
    expect(objectBindingError({}, 'obj_x1')).toMatch(/không đúng dạng/);
    expect(objectBindingProperty('ly1', 'Level')).toBe('obj_ly1_level');
    expect(objectBindingProperty(undefined, 'OBJ_ly1_level')).toBe(
      'obj_ly1_level',
    );
    expect(objectBindingProperty(undefined, 'color')).toBeUndefined();
  });

  it('binds tags to object properties and signals with bind_tags', async () => {
    const prisma = fakePrisma([tag(TANK_LEVEL, 'T1_Level')]);
    const draft = new AgentDraft(
      { screen: { name: 'Main' }, widgets: [widget()] },
      { id: SCREEN_ID, projectId: PROJECT_ID, width: 1280, height: 720 },
    );
    const tools = createToolContext(
      prisma as unknown as PrismaService,
      draft,
      {},
    );
    const bind = (item: object) =>
      runTool(
        'bind_tags',
        { bindings: [{ widgetId: 'm3d', tag: 'T1_Level', ...item }] },
        tools,
      );
    await bind({ object: 'ly1', property: 'level' });
    await bind({ property: 'obj_ly1_color' });
    expect(
      draft.widget('m3d').bindings!.map((binding) => binding.property),
    ).toEqual(['obj_ly1_level', 'obj_ly1_color']);
    await expect(bind({ object: 'ly1', property: 'red' })).rejects.toThrow(
      'gắn được: color, visible, blink, speed, level',
    );
    await expect(bind({ property: 'obj_ly7_level' })).rejects.toThrow(
      'Có: lyfloor (Floor), ly1 (T1)',
    );
  });

  it('lets proposals carry valid object bindings and names the bad ones', async () => {
    const prisma = {
      screen: {
        findUnique: () =>
          Promise.resolve({ projectId: PROJECT_ID, width: 1280, height: 720 }),
      },
      widgetDefinition: {
        findMany: () =>
          Promise.resolve([
            {
              type: 'MODEL_3D',
              defaultWidth: 400,
              defaultHeight: 300,
              defaultConfig: {},
              propertySchema: { bindable: ['visible'] },
            },
          ]),
      },
      tag: { count: () => Promise.resolve(1) },
    };
    const validator = new AgentProposalValidator(
      prisma as unknown as PrismaService,
    );
    const validate = (property: string) =>
      validator.validate(SCREEN_ID, {
        assistantMessage: 'ok',
        design: {
          widgets: [widget([{ property, tagId: TANK_LEVEL }])],
        },
      } as never);
    await expect(validate('obj_ly1_level')).resolves.toBeDefined();
    await expect(validate('obj_ly1_speed')).resolves.toBeDefined();
    await expect(validate('obj_ly1_red')).rejects.toThrow(
      'Widget Plant3D: Vật ly1 không có "red"',
    );
    await expect(validate('obj_zz_color')).rejects.toThrow('Không có vật "zz"');
  });
});
