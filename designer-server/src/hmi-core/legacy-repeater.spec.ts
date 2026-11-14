import { convertLegacyScreen, createResolver, validateDocument } from './index';

it('preserves repeater template ownership and data config during screen saves', () => {
  const parent = 'aaaaaaaa-0000-4000-8000-000000000001';
  const child = 'aaaaaaaa-0000-4000-8000-000000000002';
  const config = {
    dataSource: 'jsonTag',
    itemHeight: 45,
    sampleData: '[{"name":"X1"}]',
  };
  const { document, report } = convertLegacyScreen(
    { id: '33333333-3333-4333-8333-333333333333', width: 1920, height: 1080 },
    [
      {
        id: parent,
        name: 'Workshops',
        type: 'REPEATER',
        x: 32,
        y: 232,
        width: 286,
        height: 650,
        config,
      },
      {
        id: child,
        name: 'Workshop name',
        type: 'BUTTON',
        parentWidgetId: parent,
        x: 32,
        y: 232,
        width: 244,
        height: 43,
        config: { text: '{{name}}' },
      },
    ],
  );
  expect(document.nodes[parent].type).toBe('container');
  expect(document.nodes[parent].children).toEqual([child]);
  expect(document.nodes[parent].meta?.legacyConfig).toEqual(config);
  expect(
    report.warnings.some((warning) => warning.code === 'NON_CONTAINER_PARENT'),
  ).toBe(false);
  expect(
    validateDocument(document, { resolver: createResolver() }).filter(
      (issue) => issue.severity === 'error',
    ),
  ).toEqual([]);
});
