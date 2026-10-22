import { projectTags, runTool, type AgentToolContext } from './agent-tools';

/**
 * Token savers for what the agent loop sends to the model. Every model call
 * resends the whole conversation, so each repeated character is paid again
 * on every step.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const ALIAS = /^@\d+$/;

/** Widgets listed in the first message; larger screens list the selection. */
const START_WIDGETS = 80;
/** Projects with at most this many tags list them in the first message. */
const START_TAGS = 80;

/**
 * Short "@12" names for UUIDs (about 20 tokens each). The model only sees
 * aliases; tool arguments are translated back before the tools run.
 */
export class IdAliases {
  private readonly ids = new Map<string, string>();
  private readonly aliases = new Map<string, string>();

  alias(id: string) {
    let alias = this.aliases.get(id);
    if (!alias) {
      alias = `@${this.aliases.size + 1}`;
      this.aliases.set(id, alias);
      this.ids.set(alias, id);
    }
    return alias;
  }

  /** Text for the model: UUIDs replaced by aliases. */
  text(text: string) {
    return text.replace(UUID, (id) => this.alias(id));
  }

  /** Tool arguments from the model: aliases replaced by their UUIDs. */
  resolve(value: unknown): unknown {
    if (typeof value === 'string')
      return ALIAS.test(value.trim())
        ? (this.ids.get(value.trim()) ?? value)
        : value;
    if (Array.isArray(value)) return value.map((item) => this.resolve(item));
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, this.resolve(item)]),
      );
    return value;
  }

  /** User-facing text: aliases the model mentioned replaced by a name. */
  humanize(text: string, name: (id: string) => string | undefined) {
    return text.replace(/@\d+/g, (alias) => {
      const id = this.ids.get(alias);
      return id ? (name(id) ?? id) : alias;
    });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Same data with fewer tokens: no null/empty fields, and lists of objects as
 * {"cols":[...],"rows":[[...]]} so keys are not repeated for every item.
 */
export function compact(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.map(compact);
    if (items.length < 2 || !items.every(isRecord)) return items;
    const cols = [...new Set(items.flatMap((item) => Object.keys(item)))];
    return {
      cols,
      rows: items.map((item) => cols.map((col) => item[col] ?? null)),
    };
  }
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === null || item === undefined || item === '') continue;
    if (isRecord(item) && !Object.keys(item).length) continue;
    result[key] = compact(item);
  }
  return result;
}

/**
 * What the model would otherwise fetch in its first round: the screen
 * summary (with bindable properties per type) and, in small projects, the
 * tags. Saves a full model call on most requests.
 */
export async function startContext(
  prompt: string,
  context: AgentToolContext,
): Promise<Record<string, unknown>> {
  const summary = (await runTool(
    'get_screen_summary',
    { limit: 1000 },
    context,
  )) as {
    screen: unknown;
    widgetCount: number;
    widgets: { id?: string; parent?: string }[];
    bindable: unknown;
  };
  let widgets = summary.widgets;
  let note: string | undefined;
  if (widgets.length > START_WIDGETS) {
    // The selection, its children and its parents matter most.
    const keep = new Set(context.selection);
    for (const widget of widgets)
      if (widget.parent && keep.has(widget.parent)) keep.add(widget.id!);
    for (const widget of widgets)
      if (keep.has(widget.id!) && widget.parent) keep.add(widget.parent);
    widgets = widgets
      .filter((widget) => keep.has(widget.id!))
      .slice(0, START_WIDGETS);
    note = `${summary.widgetCount - widgets.length} widget khác: dùng get_screen_summary/read_widgets.`;
  }
  const base = {
    request: prompt,
    screen: summary.screen,
    selection: context.selection,
    widgetCount: summary.widgetCount,
    widgets,
    ...(note ? { note } : {}),
  };
  // Designing UI only: no tags, so no bindable properties either.
  if (context.designOnly) return base;
  const tags = await projectTags(context);
  return {
    ...base,
    bindable: summary.bindable,
    tagCount: tags.length,
    ...(tags.length <= START_TAGS
      ? {
          tags: tags.map((tag) => ({
            id: tag.id,
            name: tag.name,
            type: tag.dataType,
            unit: tag.unit,
            ...(context.draft.pendingTags.has(tag.id) ? { pending: true } : {}),
          })),
        }
      : {}),
  };
}
