import { Prisma } from '@prisma/client';
import { buildRoleView } from './runtime-access.service';

const TAG_A = '00000000-0000-4000-8000-0000000000c1';
const TAG_B = '00000000-0000-4000-8000-0000000000c2';

const template = {
  version: 1,
  source: '{{a | fixed:1}} / {{b}}',
  variables: [
    { alias: 'a', tagId: TAG_A },
    { alias: 'b', tagId: TAG_B },
  ],
};

function textWidget(id: string, config: Record<string, unknown>) {
  return {
    id,
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    config,
    bindings: [],
    actions: [],
  };
}

describe('runtime access of text templates', () => {
  it('are readable by the runtime roles that see the widget', () => {
    const snapshot = {
      format: 2,
      screens: [{ id: 'screen', width: 800, height: 600 }],
      writableTagIds: [],
      widgetsByScreen: {
        screen: [textWidget('value', { textTemplate: template })],
      },
    } as unknown as Prisma.JsonValue;
    const view = buildRoleView('publication', snapshot, null);
    expect([...view.readableTagIds].sort()).toEqual([TAG_A, TAG_B]);
    expect([...view.writableTagIds]).toEqual([]);
  });
});
