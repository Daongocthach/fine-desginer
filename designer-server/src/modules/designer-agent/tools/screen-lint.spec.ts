import { lintScreen } from './screen-lint';
import type { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';

const text = (config: Record<string, unknown> = {}) => ({
  id: 'a',
  type: 'TEXT',
  name: 'Label',
  position: { x: 0, y: 0, width: 100, height: 48 },
  config: {
    text: 'x'.repeat(30),
    fontSize: 10,
    wrap: false,
    lineHeight: 1.2,
    ...config,
  },
});
const rules = (widgets: SaveScreenDesignDto['widgets']) =>
  lintScreen({ widgets }, { width: 800, height: 600 }).issues.map(
    (issue) => issue.rule,
  );

describe('screen layout lint', () => {
  it('estimates text overflow with wrapping and line height', () => {
    expect(rules([text()])).toContain('text-overflow');
    expect(rules([text({ wrap: true })])).not.toContain('text-overflow');
    expect(rules([text({ wrap: true, lineHeight: 4 })])).toContain(
      'text-overflow',
    );
    expect(rules([text({ text: 'short' })])).not.toContain('text-overflow');
    expect(
      rules([{ ...text({ wrap: true }), position: { width: 100, height: 5 } }]),
    ).toContain('text-overflow');
    expect(rules([text({ text: '' })])).not.toContain('text-overflow');
  });

  it('reports duplicate names for text widgets as well as data widgets', () => {
    expect(rules([text(), { ...text(), id: 'b', name: ' label ' }])).toContain(
      'duplicate-name',
    );
  });

  it('only reports overlaps between solid siblings, allowing background stacks', () => {
    expect(rules([text(), { ...text(), id: 'b' }])).toContain('overlap');
    expect(
      rules([text(), { ...text(), id: 'b', parentWidgetId: 'other' }]),
    ).not.toContain('overlap');
    expect(
      rules([text(), { ...text(), id: 'b', type: 'RECTANGLE' }]),
    ).not.toContain('overlap');
    expect(
      rules([text(), { ...text(), id: 'b', visible: false }]),
    ).not.toContain('overlap');
  });
});
