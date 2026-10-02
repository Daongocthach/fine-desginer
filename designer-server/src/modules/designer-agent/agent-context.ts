/**
 * Builds the compact model context of a design request. Large projects have
 * thousands of tags, so only the tags relevant to the request are sent, in a
 * short form, instead of every tag with its full connection config.
 */

/** Projects with at most this many tags send all of them. */
export const AGENT_TAG_LIMIT = 150;
const GROUP_LENGTH = 80;

export interface ContextTag {
  id: string;
  name: string;
  address: string;
  dataType: string;
  access: string;
  unit: string | null;
  config: unknown;
}

export interface CompactTag {
  id: string;
  name: string;
  dataType: string;
  access: string;
  unit?: string;
  address?: string;
  /** Area/category of the tag when its config has one. */
  group?: string;
}

/** Vietnamese (accents removed) and English request words that say nothing about a tag. */
const STOP_WORDS = new Set(
  (
    'tao man hinh cho va cac nhung mot hai ba co cua voi trong theo them sua doi lam giup toi ban nay kia de la ' +
    'thi nut hien thiet ke giao dien bat dau hoach yeu cau goc da thong nhat ' +
    'the and for with create add make screen page show design please new'
  ).split(' '),
);

/** Lower-case words without Vietnamese accents, so "Bơm" matches "bom". */
export function searchWords(text: string, minLength = 2): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= minLength && !STOP_WORDS.has(word));
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function tagGroup(config: unknown): string | undefined {
  const values = record(config);
  const parts = [
    values.area,
    values.categoryName,
    values.category,
    values.group,
  ]
    .filter(
      (part): part is string => typeof part === 'string' && part.trim() !== '',
    )
    .map((part) => part.trim());
  const group = [...new Set(parts)].join(' / ');
  return group ? group.slice(0, GROUP_LENGTH) : undefined;
}

export function compactTag(tag: ContextTag): CompactTag {
  const group = tagGroup(tag.config);
  return {
    id: tag.id,
    name: tag.name,
    dataType: tag.dataType,
    access: tag.access,
    ...(tag.unit ? { unit: tag.unit } : {}),
    // The address only helps when it says more than the name.
    ...(tag.address && tag.address !== tag.name
      ? { address: tag.address }
      : {}),
    ...(group ? { group } : {}),
  };
}

/**
 * Tags for the model: all of them in small projects; otherwise the tags already
 * used by the screen, then the tags whose name, address, unit or group match
 * the request words best. Returns how many were left out.
 */
export function selectAgentTags(
  tags: readonly ContextTag[],
  options: { query: string; pinnedIds: ReadonlySet<string>; limit?: number },
): { tags: CompactTag[]; omitted: number } {
  const limit = options.limit ?? AGENT_TAG_LIMIT;
  if (tags.length <= limit) return { tags: tags.map(compactTag), omitted: 0 };

  // One-letter words count here, so "khu vực A" can pick area A.
  const words = [...new Set(searchWords(options.query, 1))];
  const indexed = tags.map((tag) => ({
    nameWords: new Set(searchWords(tag.name, 1)),
    allWords: new Set(
      searchWords(
        [
          tag.name,
          tag.address,
          tag.unit ?? '',
          tagGroup(tag.config) ?? '',
          tag.dataType,
        ].join(' '),
        1,
      ),
    ),
  }));
  // Rare words ("bom") say more than words most tags share ("trang thai", "khu vuc").
  const weight = new Map(
    words.map((word) => {
      const count = indexed.filter((item) => item.allWords.has(word)).length;
      return [word, count ? Math.log((tags.length + 1) / count) : 0] as const;
    }),
  );
  const scored = tags.map((tag, index) => {
    if (options.pinnedIds.has(tag.id))
      return { tag, index, score: Number.POSITIVE_INFINITY };
    const { nameWords, allWords } = indexed[index];
    let score = 0;
    for (const word of words) {
      const value = weight.get(word) ?? 0;
      if (nameWords.has(word)) score += 2 * value;
      else if (allWords.has(word)) score += value;
    }
    return { tag, index, score };
  });
  const matched = scored.filter((item) => item.score > 0);
  // Nothing matched (e.g. a pure layout request): give the model a sample in project order.
  const chosen = (matched.length ? matched : scored)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, limit)
    .sort((left, right) => left.index - right.index)
    .map((item) => compactTag(item.tag));
  return { tags: chosen, omitted: tags.length - chosen.length };
}

/** Tags read or written by the screen's widgets. */
export function screenTagIds(
  widgets: ReadonlyArray<{
    bindings?: ReadonlyArray<{ tagId?: string | null }>;
    actions?: ReadonlyArray<{ action?: string | null; target?: string | null }>;
  }>,
): Set<string> {
  const ids = new Set<string>();
  for (const widget of widgets) {
    for (const binding of widget.bindings ?? [])
      if (binding.tagId) ids.add(binding.tagId);
    for (const action of widget.actions ?? [])
      if (action.target && action.action?.toUpperCase() === 'WRITE_TAG')
        ids.add(action.target);
  }
  return ids;
}
