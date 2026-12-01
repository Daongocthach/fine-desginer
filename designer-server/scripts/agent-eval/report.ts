/** Pure report and comparison formatting of agent benchmark runs. */

export interface CaseResult {
  id: string;
  run: number;
  ok: boolean;
  error?: string;
  /** Top stack frames of the error, to locate it without re-running. */
  stack?: string;
  /** The agent answered in text instead of proposing a design. */
  answeredOnly?: boolean;
  ms: number;
  modelSteps: number;
  toolSteps: number;
  widgets: number;
  widgetTypes: Record<string, number>;
  lintScore: number | null;
  lintRules: string[];
  expectations: { name: string; passed: boolean; detail: string }[];
  image?: string;
  renderNote?: string;
  model?: string;
}

export interface RunMeta {
  startedAt: string;
  model?: string;
  repeat: number;
}

const avg = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const fmt = (value: number | null, digits = 1) =>
  value === null ? '-' : value.toFixed(digits);

export interface Summary {
  cases: number;
  ok: number;
  avgSeconds: number | null;
  avgToolSteps: number | null;
  avgWidgets: number | null;
  avgLint: number | null;
  expectationsPassed: number;
  expectationsTotal: number;
}

export function summarize(results: CaseResult[]): Summary {
  const done = results.filter((item) => item.ok);
  const expectations = results.flatMap((item) => item.expectations);
  return {
    cases: results.length,
    ok: done.length,
    avgSeconds: avg(done.map((item) => item.ms / 1000)),
    avgToolSteps: avg(done.map((item) => item.toolSteps)),
    avgWidgets: avg(done.map((item) => item.widgets)),
    avgLint: avg(
      done.flatMap((item) => (item.lintScore === null ? [] : [item.lintScore])),
    ),
    expectationsPassed: expectations.filter((item) => item.passed).length,
    expectationsTotal: expectations.length,
  };
}

export function formatReport(results: CaseResult[], meta: RunMeta) {
  const lines = [
    `# Agent benchmark ${meta.startedAt}`,
    '',
    `Model: ${meta.model ?? 'default'} - repeat: ${meta.repeat}`,
    '',
    '| case | run | ok | time (s) | model/tool steps | widgets | lint | expectations | lint rules |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const item of results) {
    const passed = item.expectations.filter((e) => e.passed).length;
    const failed = item.expectations
      .filter((e) => !e.passed)
      .map((e) => e.name)
      .join(', ');
    lines.push(
      `| ${item.id} | ${item.run} | ${item.ok ? (item.answeredOnly ? 'answer' : 'yes') : 'ERR'} | ${fmt(item.ms / 1000)} | ${item.modelSteps}/${item.toolSteps} | ${item.widgets} | ${item.lintScore ?? '-'} | ${passed}/${item.expectations.length}${failed ? ` (fail: ${failed})` : ''} | ${[...new Set(item.lintRules)].join(', ') || '-'} |`,
    );
  }
  const s = summarize(results);
  lines.push(
    '',
    `**Average** (ok cases): ${s.ok}/${s.cases} ok, ${fmt(s.avgSeconds)}s, ${fmt(s.avgToolSteps)} tool steps, ${fmt(s.avgWidgets)} widgets, lint ${fmt(s.avgLint)}, expectations ${s.expectationsPassed}/${s.expectationsTotal}`,
  );
  const errors = results.filter((item) => item.error);
  if (errors.length) {
    lines.push('', '## Errors');
    for (const item of errors) lines.push(`- ${item.id}#${item.run}: ${item.error}`);
  }
  return `${lines.join('\n')}\n`;
}

const sign = (value: number | null, digits = 1) =>
  value === null ? '-' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
const diff = (a: number | null, b: number | null) =>
  a === null || b === null ? null : b - a;

/** Per-case means of a run: repeated runs of one case are averaged. */
function byCase(results: CaseResult[]) {
  const map = new Map<string, CaseResult[]>();
  for (const item of results) map.set(item.id, [...(map.get(item.id) ?? []), item]);
  return map;
}

export function formatComparison(
  oldResults: CaseResult[],
  newResults: CaseResult[],
) {
  const before = byCase(oldResults);
  const after = byCase(newResults);
  const lines = [
    '| case | lint | widgets | time (s) | tool steps | expectations |',
    '|---|---|---|---|---|---|',
  ];
  for (const [id, runs] of after) {
    const old = before.get(id);
    if (!old) {
      lines.push(`| ${id} | new | | | | |`);
      continue;
    }
    const a = summarize(old);
    const b = summarize(runs);
    lines.push(
      `| ${id} | ${fmt(a.avgLint)} -> ${fmt(b.avgLint)} (${sign(diff(a.avgLint, b.avgLint))}) | ${fmt(a.avgWidgets)} -> ${fmt(b.avgWidgets)} | ${fmt(a.avgSeconds)} -> ${fmt(b.avgSeconds)} (${sign(diff(a.avgSeconds, b.avgSeconds))}) | ${fmt(a.avgToolSteps)} -> ${fmt(b.avgToolSteps)} | ${a.expectationsPassed}/${a.expectationsTotal} -> ${b.expectationsPassed}/${b.expectationsTotal} |`,
    );
  }
  const a = summarize(oldResults);
  const b = summarize(newResults);
  lines.push(
    '',
    `**Overall**: ok ${a.ok}/${a.cases} -> ${b.ok}/${b.cases}; lint ${fmt(a.avgLint)} -> ${fmt(b.avgLint)} (${sign(diff(a.avgLint, b.avgLint))}); time ${fmt(a.avgSeconds)}s -> ${fmt(b.avgSeconds)}s (${sign(diff(a.avgSeconds, b.avgSeconds))}); tool steps ${fmt(a.avgToolSteps)} -> ${fmt(b.avgToolSteps)}; expectations ${a.expectationsPassed}/${a.expectationsTotal} -> ${b.expectationsPassed}/${b.expectationsTotal}`,
  );
  return `${lines.join('\n')}\n`;
}
