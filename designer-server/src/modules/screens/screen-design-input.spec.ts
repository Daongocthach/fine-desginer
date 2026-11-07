import { BadRequestException } from '@nestjs/common';
import { prepareDesignActions } from './screen-design-input';

describe('prepareDesignActions', () => {
  it('drops retired runtime actions (login, LOGOUT) and preserves sortOrder of remaining actions', () => {
    const targetUuid = '10000000-0000-4000-8000-000000000001';
    const widgets = [
      {
        id: '20000000-0000-4000-8000-000000000001',
        name: 'Sign in button',
        type: 'BUTTON',
        actions: [
          { event: 'click', type: 'login', sortOrder: 0 },
          { event: 'CLICK', action: 'LOGOUT', sortOrder: 1 },
          {
            event: 'click',
            action: 'NAVIGATE_SCREEN',
            target: targetUuid,
            sortOrder: 2,
          },
          {
            event: 'click',
            action: 'WRITE_TAG',
            target: targetUuid,
            config: { mode: 'toggle' },
            sortOrder: 3,
          },
        ],
      },
    ];

    const result = prepareDesignActions(widgets);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      widgetId: widgets[0].id,
      event: 'CLICK',
      action: 'NAVIGATE_SCREEN',
      target: targetUuid,
      sortOrder: 0,
    });
    expect(result[1]).toMatchObject({
      widgetId: widgets[0].id,
      event: 'CLICK',
      action: 'WRITE_TAG',
      target: targetUuid,
      sortOrder: 1,
    });
  });

  it('still throws BadRequestException on unknown actions like FOO', () => {
    const widgets = [
      {
        id: '20000000-0000-4000-8000-000000000001',
        name: 'Custom button',
        type: 'BUTTON',
        actions: [{ event: 'click', action: 'FOO' }],
      },
    ];

    expect(() => prepareDesignActions(widgets)).toThrow(BadRequestException);
    expect(() => prepareDesignActions(widgets)).toThrow(/action "FOO" is not supported/);
  });
});
