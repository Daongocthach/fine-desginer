/**
 * Where the tags of a project are used: bindings (and their formulas),
 * write actions, scripts, event watches, popup parameters, text templates and
 * any other widget config that names a tag. References to tags that are not
 * tags of the project are reported as broken.
 */
export type TagUsageKind =
  | 'binding'
  | 'formula'
  | 'write'
  | 'script'
  | 'event'
  | 'popupParam'
  | 'config'
  | 'handler';

export interface TagUsage {
  tagId: string;
  kind: TagUsageKind;
  screenId: string | null;
  screenName: string | null;
  widgetId: string | null;
  widgetName: string | null;
  /** Bound property, event or config path, when known. */
  detail: string | null;
}

export interface TagUsageReport {
  usages: TagUsage[];
  /** References to tag ids that are not tags of the project. */
  broken: TagUsage[];
  /** Tags of the project that nothing references. */
  unusedTagIds: string[];
}

export interface UsageWidget {
  id: string;
  name: string | null;
  type: string;
  screenId: string;
  config: unknown;
  bindings: Array<{
    tagId: string;
    property: string;
    bindingType: string;
    config: unknown;
  }>;
  actions: Array<{
    event: string;
    action: string;
    target: string | null;
    config: unknown;
  }>;
}

export interface UsageHandler {
  id: string;
  name?: string | null;
  screenId: string | null;
  event: string;
  action: string;
  target: string | null;
  config: unknown;
}

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function collectTagUsages(
  tagIds: readonly string[],
  screens: ReadonlyArray<{ id: string; name: string }>,
  widgets: readonly UsageWidget[],
  handlers: readonly UsageHandler[] = [],
): TagUsageReport {
  const known = new Set(tagIds.map((id) => id.toLowerCase()));
  const screenNames = new Map(
    screens.map((screen) => [screen.id, screen.name]),
  );
  const usages: TagUsage[] = [];
  const broken: TagUsage[] = [];
  const used = new Set<string>();
  const seen = new Set<string>();

  // `strict`: the value must be a tag (broken when it is not); otherwise only
  // ids that are tags of the project count (config may hold other ids).
  const add = (
    raw: unknown,
    kind: TagUsageKind,
    where: Omit<TagUsage, 'tagId' | 'kind'>,
    strict: boolean,
  ) => {
    if (typeof raw !== 'string' || !raw) return;
    const tagId = raw.toLowerCase();
    const isTag = known.has(tagId);
    if (!isTag && !strict) return;
    const key = `${tagId}|${kind}|${where.widgetId ?? ''}|${where.detail ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    const usage: TagUsage = { tagId, kind, ...where };
    if (isTag) {
      usages.push(usage);
      used.add(tagId);
    } else broken.push(usage);
  };

  for (const widget of widgets) {
    const base = {
      screenId: widget.screenId,
      screenName: screenNames.get(widget.screenId) ?? null,
      widgetId: widget.id,
      widgetName: widget.name || widget.type,
    };
    for (const binding of widget.bindings) {
      add(
        binding.tagId,
        'binding',
        { ...base, detail: binding.property },
        true,
      );
      for (const [name, tagId] of Object.entries(
        object(object(binding.config).formulaTags),
      ))
        add(
          tagId,
          'formula',
          { ...base, detail: `${binding.property}.${name}` },
          true,
        );
    }
    for (const action of widget.actions) {
      const name = action.action.toUpperCase();
      const config = object(action.config);
      if (name === 'WRITE_TAG')
        add(action.target, 'write', { ...base, detail: action.event }, true);
      if (name === 'RUN_SCRIPT')
        for (const tagId of [
          ...strings(config.readTagIds),
          ...strings(config.writeTagIds),
        ])
          add(
            tagId,
            'script',
            { ...base, detail: String(config.function ?? '') },
            true,
          );
      if (name === 'OPEN_POPUP')
        for (const tagId of Object.values(object(config.tagMap)))
          add(tagId, 'popupParam', { ...base, detail: action.target }, true);
      for (const tagId of strings(config.tagIds))
        add(tagId, 'event', { ...base, detail: action.event }, true);
    }
    // Anything else in the config that names a tag (text templates, chart series, tables…).
    const json = JSON.stringify(widget.config ?? {});
    for (const match of json.matchAll(UUID_RE))
      add(match[0], 'config', { ...base, detail: null }, false);
  }

  for (const handler of handlers) {
    const base = {
      screenId: handler.screenId,
      screenName: handler.screenId
        ? (screenNames.get(handler.screenId) ?? null)
        : null,
      widgetId: null,
      widgetName: handler.name ?? null,
      detail: handler.event,
    };
    const config = object(handler.config);
    if (handler.action.toUpperCase() === 'WRITE_TAG')
      add(handler.target, 'handler', base, true);
    for (const tagId of [
      ...strings(config.tagIds),
      ...strings(config.readTagIds),
      ...strings(config.writeTagIds),
    ])
      add(tagId, 'handler', base, true);
  }

  return {
    usages,
    broken,
    unusedTagIds: tagIds.filter((id) => !used.has(id.toLowerCase())),
  };
}
