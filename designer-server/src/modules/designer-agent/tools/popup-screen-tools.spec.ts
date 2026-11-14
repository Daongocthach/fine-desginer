import { describeTools, runTool } from './agent-tools';
import { fakePrisma, workspace } from './testing/agent-fixtures';
import { PALETTE_WIDGET_TYPES } from './agent-tool-data';
import { WIDGET_CHOICE_GUIDE } from './widget-config';

describe('popup screens in designer tools', () => {
  const button = (id: string, type = 'BUTTON') => ({
    id, name: id, type,
    position: { x: 0, y: 0, width: 100, height: 60, rotation: 0, zIndex: 0 },
    visible: true, locked: false, config: {}, bindings: [], actions: [],
  });

  it('creates a popup screen and attaches an open action to a button', async () => {
    const { draft, tools } = workspace([button('open')], fakePrisma([]));
    const screen = await runTool('create_screen', { name: 'Dialog', type: 'POPUP' }, tools) as { id: string };
    expect(draft.screenOperations).toEqual([
      expect.objectContaining({ screenType: 'POPUP', screenId: screen.id }),
    ]);
    await runTool('set_navigation', { links: [{ widgetId: 'open', screen: screen.id }] }, tools);
    expect(draft.widget('open').actions).toEqual([
      expect.objectContaining({ action: 'OPEN_POPUP', target: screen.id }),
    ]);
    await runTool('set_navigation', { links: [{ widgetId: 'open', screen: 'Main' }] }, tools);
    expect(draft.widget('open').actions).toEqual([
      expect.objectContaining({ action: 'NAVIGATE_SCREEN' }),
    ]);
  });

  it('validates screen types and directs dialogs to a button action', async () => {
    const { tools } = workspace([button('nav', 'NAVIGATION_BUTTON')], fakePrisma([]));
    await expect(runTool('create_screen', { name: 'Bad', type: 'other' }, tools)).rejects.toThrow();
    const screen = await runTool('create_screen', { name: 'Dialog', type: 'POPUP' }, tools) as { id: string };
    await expect(runTool('set_navigation', { links: [{ widgetId: 'nav', screen: screen.id }] }, tools)).rejects.toThrow('BUTTON');
    expect(WIDGET_CHOICE_GUIDE).toContain('create_screen type POPUP');
    expect(describeTools()).toContain('create_screen');
    expect([...PALETTE_WIDGET_TYPES]).toContain('BUTTON');
  });
});
