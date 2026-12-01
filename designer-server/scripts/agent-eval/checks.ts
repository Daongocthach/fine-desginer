/** Pure parts of the agent benchmark: prompt cases, expectation checks, widget stats. */

export interface EvalExpect {
  minWidgets?: number;
  /** Widget types that must appear; "A|B" accepts any of the alternatives. */
  types?: string[];
  /** No widget may carry a binding and no tag may be created. */
  noTags?: boolean;
  /** Tag names that must be bound by at least one widget. */
  bindsTags?: string[];
}

export interface EvalCase {
  id: string;
  prompt: string;
  screen: { width: number; height: number };
  expect: EvalExpect;
}

export interface DesignWidget {
  type: string;
  bindings?: { tagId: string }[];
}

export interface ExpectationResult {
  name: string;
  passed: boolean;
  detail: string;
}

export function widgetTypeCounts(widgets: DesignWidget[]) {
  const counts: Record<string, number> = {};
  for (const widget of widgets) {
    const type = widget.type.toUpperCase();
    counts[type] = (counts[type] ?? 0) + 1;
  }
  return counts;
}

/** Checks one design against the case expectations. `tagNames` maps tag ids to names. */
export function checkExpectations(
  expectation: EvalExpect,
  widgets: DesignWidget[],
  tagNames: ReadonlyMap<string, string> = new Map(),
  tagOperations = 0,
): ExpectationResult[] {
  const results: ExpectationResult[] = [];
  const counts = widgetTypeCounts(widgets);
  if (expectation.minWidgets !== undefined)
    results.push({
      name: 'minWidgets',
      passed: widgets.length >= expectation.minWidgets,
      detail: `${widgets.length}/${expectation.minWidgets}`,
    });
  for (const wanted of expectation.types ?? []) {
    const options = wanted.split('|').map((item) => item.trim().toUpperCase());
    const found = options.find((option) => counts[option]);
    results.push({
      name: `type:${wanted}`,
      passed: Boolean(found),
      detail: found ? `${found} x${counts[found]}` : 'missing',
    });
  }
  const bound = widgets.flatMap((widget) => widget.bindings ?? []);
  if (expectation.noTags)
    results.push({
      name: 'noTags',
      passed: bound.length === 0 && tagOperations === 0,
      detail: `${bound.length} bindings, ${tagOperations} tag ops`,
    });
  if (expectation.bindsTags?.length) {
    const names = new Set(
      bound.map((binding) => tagNames.get(binding.tagId) ?? binding.tagId),
    );
    for (const name of expectation.bindsTags)
      results.push({
        name: `binds:${name}`,
        passed: names.has(name),
        detail: names.has(name) ? 'bound' : 'not bound',
      });
  }
  return results;
}
