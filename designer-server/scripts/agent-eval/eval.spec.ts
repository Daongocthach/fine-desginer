import { checkExpectations } from './checks';
import { formatComparison, formatReport, summarize, type CaseResult } from './report';

const result = (over: Partial<CaseResult> = {}): CaseResult => ({
  id: 'a',
  run: 1,
  ok: true,
  ms: 10000,
  modelSteps: 3,
  toolSteps: 5,
  widgets: 10,
  widgetTypes: {},
  lintScore: 80,
  lintRules: ['overlap'],
  expectations: [{ name: 'x', passed: true, detail: '' }],
  ...over,
});

describe('checkExpectations', () => {
  it('checks count, alternative types and noTags', () => {
    const widgets = [{ type: 'text' }, { type: 'PIE_CHART', bindings: [{ tagId: 't1' }] }];
    const out = checkExpectations(
      { minWidgets: 3, types: ['DONUT_CHART|PIE_CHART', 'BUTTON'], noTags: true },
      widgets,
    );
    expect(out.map((r) => r.passed)).toEqual([false, true, false, false]);
  });
  it('resolves bound tag names', () => {
    const out = checkExpectations(
      { bindsTags: ['Tank1_Level'] },
      [{ type: 'TEXT', bindings: [{ tagId: 't1' }] }],
      new Map([['t1', 'Tank1_Level']]),
    );
    expect(out[0].passed).toBe(true);
  });
});

describe('report', () => {
  it('summarizes only ok cases for averages', () => {
    const s = summarize([result(), result({ ok: false, lintScore: null, ms: 1 })]);
    expect(s.ok).toBe(1);
    expect(s.avgLint).toBe(80);
  });
  it('prints a table and a comparison with deltas', () => {
    const report = formatReport([result()], { startedAt: 't', repeat: 1 });
    expect(report).toContain('| a | 1 | yes | 10.0 | 3/5 | 10 | 80 | 1/1');
    const cmp = formatComparison([result()], [result({ lintScore: 90 })]);
    expect(cmp).toContain('80.0 -> 90.0 (+10.0)');
  });
});
