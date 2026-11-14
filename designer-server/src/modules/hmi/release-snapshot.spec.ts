import { buildReleaseSnapshot, type ReleaseProject } from './release-snapshot';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '20000000-0000-4000-8000-000000000001';

function input(tags: unknown[]) {
  const project = {
    id: projectId,
    name: 'Plant',
    screenWidth: 1920,
    screenHeight: 1080,
    screenTheme: 'light',
    screenBackground: null,
    languages: [],
    codeAssets: [],
    eventHandlers: [],
    screens: [
      {
        id: screenId,
        projectId,
        type: 'PAGE',
        name: 'Main',
        isStartup: true,
        width: 1920,
        height: 1080,
        background: null,
        config: {},
      },
    ],
  } as unknown as ReleaseProject;
  const tx = {
    widgetTranslation: { findMany: jest.fn().mockResolvedValue([]) },
    projectGlossaryTerm: { findMany: jest.fn().mockResolvedValue([]) },
    widget: { findMany: jest.fn().mockResolvedValue([]) },
    projectPublication: { findFirst: jest.fn().mockResolvedValue(null) },
    tag: { findMany: jest.fn().mockResolvedValue(tags) },
  };
  return {
    tx,
    args: {
      tx: tx as never,
      projectId,
      input: {
        projectId,
        project,
        startup: project.screens[0],
        documents: {},
        components: {},
        assets: {},
        writable: new Set<string>(),
      },
    },
  };
}

describe('buildReleaseSnapshot session variables', () => {
  it('includes the tags written through a Screen POPUP faceplate', async () => {
    const { tx, args } = input([]);
    const popupId = '20000000-0000-4000-8000-000000000002';
    const templateTag = '30000000-0000-4000-8000-000000000001';
    const instanceTag = '30000000-0000-4000-8000-000000000002';
    args.input.project.screens.push({
      ...args.input.startup,
      id: popupId,
      type: 'POPUP',
      isStartup: false,
    });
    tx.widget.findMany.mockResolvedValue([
      {
        id: '40000000-0000-4000-8000-000000000001',
        screenId,
        type: 'BUTTON',
        actions: [
          {
            event: 'CLICK',
            action: 'OPEN_POPUP',
            target: popupId,
            config: { tagMap: { [templateTag]: instanceTag } },
          },
        ],
      },
      {
        id: '40000000-0000-4000-8000-000000000002',
        screenId: popupId,
        type: 'NUMERIC_INPUT',
        bindings: [
          { property: 'value', bindingType: 'TWO_WAY', tagId: templateTag },
        ],
      },
    ] as never);
    const { snapshot } = await buildReleaseSnapshot(args.tx, args.input);
    expect(snapshot.writableTagIds).toContain(instanceTag);
  });
  it('lists the session variables of the project', async () => {
    const { tx, args } = input([
      {
        id: 'a',
        name: 'view_mode',
        dataType: 'NUMBER',
        config: { scope: 'SESSION' },
      },
      { id: 'b', name: 'weather', dataType: 'JSON', config: {} },
      {
        id: 'c',
        name: 'page',
        dataType: 'STRING',
        config: { scope: 'SESSION' },
      },
    ]);
    const { snapshot } = await buildReleaseSnapshot(args.tx, args.input);
    expect(snapshot.sessionVariables).toEqual([
      { id: 'a', name: 'view_mode', dataType: 'NUMBER' },
      { id: 'c', name: 'page', dataType: 'STRING' },
    ]);
    expect(tx.tag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ projectId }),
      }),
    );
  });

  it('is an empty list when the project has no session variables', async () => {
    const { args } = input([
      { id: 'b', name: 'weather', dataType: 'JSON', config: {} },
    ]);
    const { snapshot } = await buildReleaseSnapshot(args.tx, args.input);
    expect(snapshot.sessionVariables).toEqual([]);
  });
});
