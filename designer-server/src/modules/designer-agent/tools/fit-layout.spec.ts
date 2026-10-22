import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import {
  absoluteChildPosition,
  fitWidgets,
  hugContainers,
  relayoutAndFit,
} from './fit-layout';

const SCREEN = { width: 1920, height: 1080 };

function box(
  id: string,
  [x, y, width, height]: number[],
  extra: Partial<ScreenDesignWidgetDto> = {},
): ScreenDesignWidgetDto {
  return {
    id,
    name: id,
    type: 'TEXT',
    parentWidgetId: null,
    position: { x, y, width, height },
    config: {},
    bindings: [],
    actions: [],
    ...extra,
  } as ScreenDesignWidgetDto;
}

const at = (widget: ScreenDesignWidgetDto) => {
  const { x, y, width, height } = widget.position!;
  return [x, y, width, height];
};

describe('agent layout repairs', () => {
  it('reads child offsets from the parent corner as absolute positions', () => {
    const diagram = box('diagram', [236, 84, 1668, 390], { type: 'PANEL' });
    expect(
      absoluteChildPosition(diagram, { x: 30, y: 50, width: 200, height: 310 }),
    ).toEqual({ x: 266, y: 134 });
    // Already absolute: kept.
    expect(
      absoluteChildPosition(diagram, {
        x: 270,
        y: 200,
        width: 120,
        height: 55,
      }),
    ).toEqual({ x: 270, y: 200 });
  });

  it('sizes an unsized flex container to its children', () => {
    const group = box('group', [1576, 0, 320, 220], {
      type: 'GROUP',
      config: { autoLayout: { mode: 'flex', direction: 'row', gap: 24 } },
    });
    const kids = ['a', 'b', 'c'].map((id) =>
      box(id, [0, 0, 180, 40], { parentWidgetId: 'group' }),
    );
    hugContainers(
      [group, ...kids],
      new Map([['group', { width: true, height: true }]]),
    );
    expect(at(group)).toEqual([1576, 0, 588, 40]);
  });

  it('keeps changed widgets inside their parent and the screen', () => {
    const header = box('header', [220, 0, 1700, 72], { type: 'PANEL' });
    const tall = box('tall', [244, -74, 320, 220], {
      type: 'GROUP',
      parentWidgetId: 'header',
    });
    const child = box('child', [244, -74, 180, 40], { parentWidgetId: 'tall' });
    const offScreen = box('off', [1800, 10, 300, 40]);
    const untouched = box('untouched', [1900, 10, 300, 40]);
    const widgets = [header, tall, child, offScreen, untouched];
    fitWidgets(widgets, SCREEN, new Set(['header', 'tall', 'child', 'off']));
    expect(at(tall)).toEqual([244, 0, 320, 72]);
    // Dragged along with its parent.
    expect(at(child)).toEqual([244, 0, 180, 40]);
    expect(at(offScreen)).toEqual([1620, 10, 300, 40]);
    expect(at(untouched)).toEqual([1900, 10, 300, 40]);
  });

  it('shrinks the children of an overflowing flex row to fit it', () => {
    const row = box('row', [0, 0, 600, 60], {
      type: 'GROUP',
      config: { autoLayout: { mode: 'flex', direction: 'row', gap: 24 } },
    });
    const kids = Array.from({ length: 6 }, (_, index) =>
      box(`k${index}`, [0, 0, 180, 40], { parentWidgetId: 'row' }),
    );
    relayoutAndFit([row, ...kids], SCREEN);
    const right = Math.max(
      ...kids.map((kid) => kid.position!.x! + kid.position!.width!),
    );
    expect(right).toBeLessThanOrEqual(600);
    expect(kids[0].position!.width).toBe(80);
  });
});
