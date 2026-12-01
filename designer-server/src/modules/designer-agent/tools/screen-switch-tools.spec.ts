import { runTool } from './agent-tools';
import {
  OTHER_SCREEN_ID,
  PROJECT_ID,
  SCREEN_ID,
  fakePrisma,
  workspace,
} from './testing/agent-fixtures';
import { draftScreenDesigns } from '../agent-screen-designs';

const text = (id: string) => ({
  id,
  name: id,
  type: 'TEXT',
  position: { x: 0, y: 0, width: 100, height: 40, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config: { text: id },
  bindings: [],
  actions: [],
});

describe('open_screen', () => {
  function setup() {
    const { draft, tools } = workspace([text('title')], fakePrisma([]));
    tools.loadScreen = jest.fn(async (id: string) => ({
      screen: {
        id,
        projectId: PROJECT_ID,
        width: 800,
        height: 600,
        name: 'Home',
        designVersion: 7,
      },
      base: { screen: { name: 'Home' }, widgets: [text('home-title')] },
    }));
    return { draft, tools };
  }

  it('edits another screen and keeps both drafts for one proposal', async () => {
    const { draft, tools } = setup();
    const opened = (await runTool(
      'open_screen',
      { screen: 'Home' },
      tools,
    )) as {
      id: string;
      widgets: number;
    };
    expect(opened).toMatchObject({ id: OTHER_SCREEN_ID, widgets: 1 });
    expect(draft.screen).toMatchObject({ id: OTHER_SCREEN_ID, width: 800 });
    draft.addWidgets([text('home-extra')]);

    await runTool('open_screen', { screen: SCREEN_ID }, tools);
    expect(draft.screen.id).toBe(SCREEN_ID);
    expect(draft.widgets.map((item) => item.id)).toEqual(['title']);
    // Reopening keeps the edits made before; the screen is loaded once.
    await runTool('open_screen', { screen: 'Home' }, tools);
    expect(draft.widgets.map((item) => item.id)).toEqual([
      'home-title',
      'home-extra',
    ]);
    expect(tools.loadScreen).toHaveBeenCalledTimes(1);

    draft.focusPrimary();
    expect(draft.screen.id).toBe(SCREEN_ID);
    expect(draft.hasChanges()).toBe(true);
    const others = draft.otherScreenChanges();
    expect(others).toHaveLength(1);
    expect(others[0].screen).toMatchObject({
      id: OTHER_SCREEN_ID,
      designVersion: 7,
    });
    expect(others[0].document.widgets).toHaveLength(2);
  });

  it('designs a screen the same request creates', async () => {
    const { draft, tools } = setup();
    const created = (await runTool(
      'create_screen',
      { name: 'Alarms' },
      tools,
    )) as {
      id: string;
    };
    await runTool('open_screen', { screen: created.id }, tools);
    expect(draft.screen).toMatchObject({ id: created.id, pending: true });
    expect(draft.widgets).toEqual([]);
    draft.addWidgets([text('alarm-title')]);
    draft.focusPrimary();
    expect(draft.otherScreenChanges()).toEqual([
      expect.objectContaining({
        screen: expect.objectContaining({ id: created.id, name: 'Alarms' }),
      }),
    ]);
    expect(tools.loadScreen).not.toHaveBeenCalled();
  });

  it('does not count an opened screen without edits as a change', async () => {
    const { draft, tools } = setup();
    await runTool('open_screen', { screen: 'Home' }, tools);
    draft.focusPrimary();
    expect(draft.otherScreenChanges()).toEqual([]);
    expect(draft.hasChanges()).toBe(false);
  });

  it('accepts aliases and rejects unknown screens', async () => {
    const { tools } = setup();
    await expect(
      runTool('switch_screen', { screen: 'Nowhere' }, tools),
    ).rejects.toThrow('không có màn hình');
  });
});

describe('draftScreenDesigns', () => {
  it('turns the other screen drafts into operations, checking pending ones against the request screen', async () => {
    const { draft, tools } = workspace([text('title')], fakePrisma([]));
    tools.loadScreen = async (id: string) => ({
      screen: {
        id,
        projectId: PROJECT_ID,
        width: 800,
        height: 600,
        name: 'Home',
        designVersion: 7,
      },
      base: { screen: { name: 'Home' }, widgets: [] },
    });
    await runTool('open_screen', { screen: 'Home' }, tools);
    draft.addWidgets([text('home-title')]);
    const created = (await runTool(
      'create_screen',
      { name: 'Alarms' },
      tools,
    )) as { id: string };
    await runTool('open_screen', { screen: created.id }, tools);
    draft.addWidgets([text('alarm-title')]);
    const validate = jest.fn(async () => ({ warnings: ['w'] }));
    const validator = {
      savedBindings: () => new Set<string>(),
      diffOperations: (
        _base: unknown,
        document: { widgets: { id: string }[] },
      ) =>
        document.widgets.map((item) => ({ type: 'ADD_WIDGET', widget: item })),
    };
    const designs = await draftScreenDesigns(
      draft,
      validator as never,
      validate as never,
    );
    expect(designs).toEqual([
      expect.objectContaining({
        screenId: created.id,
        name: 'Alarms',
        pending: true,
        baseVersion: 0,
        warnings: ['w'],
      }),
      expect.objectContaining({
        screenId: OTHER_SCREEN_ID,
        name: 'Home',
        baseVersion: 7,
      }),
    ]);
    expect(validate.mock.calls.map((call) => (call as unknown[])[0])).toEqual([
      SCREEN_ID,
      OTHER_SCREEN_ID,
    ]);
  });
});
