import { releaseCodeAssets, releaseHandlerIssues } from './releases.service';

const script = (id: string, name: string, source: string) => ({
  id,
  kind: 'SCRIPT',
  name,
  source,
});

describe('releaseCodeAssets', () => {
  const a = script(
    'a',
    'a.js',
    "import { b } from './lib/b.js'\nexport function main() {}",
  );
  const b = script('b', 'lib/b.js', 'export const b = () => 1');
  const unused = script('u', 'unused.js', 'export function x() {}');
  const html = { id: 'h', kind: 'HTML', name: 'card', source: '<p></p>' };
  const legacy = script('l', 'legacy.js', 'export function old() {}');
  const handler = script('t', 'tick.js', 'export function tick() {}');

  it('keeps referenced scripts, their imports and linked HTML only', () => {
    const kept = releaseCodeAssets(
      [a, b, unused, html, legacy, handler],
      [
        {
          config: { htmlAssetId: 'h' },
          actions: [
            {
              action: 'RUN_SCRIPT',
              config: { assetId: 'a', function: 'main' },
            },
          ],
        },
        { config: { scriptAssetId: 'l', scriptFunction: 'old' } },
      ],
      [{ action: 'RUN_SCRIPT', config: { assetId: 't', function: 'tick' } }],
    );
    expect(kept.map((asset) => asset.id).sort()).toEqual([
      'a',
      'b',
      'h',
      'l',
      't',
    ]);
  });

  it('reports handlers calling missing scripts or functions', () => {
    const issues = releaseHandlerIssues(
      [
        {
          id: '1',
          screenId: 's',
          event: 'TIMER',
          action: 'RUN_SCRIPT',
          config: { assetId: 't', function: 'nope' },
        },
        {
          id: '2',
          screenId: null,
          event: 'RUNTIME_START',
          action: 'RUN_SCRIPT',
          config: { assetId: 'gone', function: 'x' },
        },
        {
          id: '3',
          screenId: null,
          event: 'RUNTIME_START',
          action: 'RUN_SCRIPT',
          config: { assetId: 't', function: 'tick' },
        },
      ],
      [handler],
      [{ id: 's', name: 'Main' }],
    );
    expect(issues.map((issue) => issue.path)).toEqual([
      'Main: event handler TIMER',
      'Project: event handler RUNTIME_START',
    ]);
    expect(issues.every((issue) => issue.severity === 'error')).toBe(true);
  });
});
