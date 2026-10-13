/**
 * Finds project tags for the roles of a piece of equipment ("run", "fault",
 * "speed"…) without a model: names, addresses and groups are compared with a
 * Vietnamese/English role dictionary, the equipment code and the data type.
 * Works for tags that do not follow a naming convention as long as some part
 * of the tag (name, address, OPC UA path, group) says what it is.
 */

export type TagRole =
  | 'run'
  | 'fault'
  | 'speed'
  | 'current'
  | 'open'
  | 'position'
  | 'level'
  | 'high'
  | 'low'
  | 'pressure'
  | 'flow'
  | 'temperature'
  | 'value';

interface RoleSpec {
  /** Accent-free keywords; multi-word ones are matched as phrases. */
  keywords: string[];
  kind: 'bool' | 'number' | 'any';
  units?: string[];
  label: string;
}

export const TAG_ROLES: Record<TagRole, RoleSpec> = {
  run: {
    keywords: [
      'run',
      'running',
      'chay',
      'dang chay',
      'hoat dong',
      'rn',
      'on',
      'start status',
    ],
    kind: 'bool',
    label: 'Trạng thái chạy',
  },
  fault: {
    keywords: [
      'fault',
      'alarm',
      'trip',
      'loi',
      'su co',
      'err',
      'error',
      'flt',
      'alm',
      'canh bao',
      'bao loi',
      'ol',
      'overload',
      'qua tai',
    ],
    kind: 'bool',
    label: 'Lỗi',
  },
  speed: {
    keywords: [
      'speed',
      'toc do',
      'rpm',
      'freq',
      'frequency',
      'tan so',
      'hz',
      'spd',
      'vfd',
      'sp',
    ],
    kind: 'number',
    units: ['rpm', 'hz', '%'],
    label: 'Tốc độ',
  },
  current: {
    keywords: ['current', 'dong dien', 'amp', 'ampe', 'cur', 'ia', 'amps'],
    kind: 'number',
    units: ['a', 'ma'],
    label: 'Dòng điện',
  },
  open: {
    keywords: ['open', 'opened', 'mo', 'da mo', 'zso', 'op', 'is open'],
    kind: 'bool',
    label: 'Đã mở',
  },
  position: {
    keywords: [
      'position',
      'pos',
      'vi tri',
      'do mo',
      'opening',
      'feedback',
      'fb',
    ],
    kind: 'number',
    units: ['%'],
    label: 'Độ mở',
  },
  level: {
    keywords: ['level', 'muc', 'lvl', 'lt', 'muc nuoc', 'chieu cao'],
    kind: 'number',
    units: ['%', 'm', 'mm', 'cm'],
    label: 'Mức',
  },
  high: {
    keywords: [
      'high',
      'cao',
      'hh',
      'hi',
      'lsh',
      'lah',
      'muc cao',
      'tran',
      'overflow',
    ],
    kind: 'bool',
    label: 'Mức cao',
  },
  low: {
    keywords: ['low', 'thap', 'll', 'lo', 'lsl', 'lal', 'muc thap', 'can'],
    kind: 'bool',
    label: 'Mức thấp',
  },
  pressure: {
    keywords: ['pressure', 'ap suat', 'pt', 'press', 'pres', 'ap luc'],
    kind: 'number',
    units: ['bar', 'kpa', 'mpa', 'psi', 'pa'],
    label: 'Áp suất',
  },
  flow: {
    keywords: ['flow', 'luu luong', 'ft', 'fit', 'fl'],
    kind: 'number',
    units: ['m3/h', 'm3h', 'l/s', 'l/min', 'lpm', 'm3'],
    label: 'Lưu lượng',
  },
  temperature: {
    keywords: ['temperature', 'temp', 'nhiet do', 'nhiet', 'tt', 'te'],
    kind: 'number',
    units: ['°c', 'c', 'degc', 'f'],
    label: 'Nhiệt độ',
  },
  value: {
    keywords: ['value', 'pv', 'gia tri'],
    kind: 'any',
    label: 'Giá trị',
  },
};

export const TAG_ROLE_NAMES = Object.keys(TAG_ROLES) as TagRole[];

export interface MatchableTag {
  id: string;
  name: string;
  address: string;
  dataType: string;
  unit?: string | null;
  config?: unknown;
}

export interface TagCandidate {
  tagId: string;
  name: string;
  score: number;
  /** 0..1 */
  confidence: number;
  reasons: string[];
}

/** Lower case, accents removed, camelCase and letter/digit boundaries split. */
export function normalizeText(text: string): string {
  return text
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9%°/]+/g, ' ')
    .trim();
}

export function compactText(text: string): string {
  return normalizeText(text).replace(/[^a-z0-9]/g, '');
}

function tokens(text: string): string[] {
  const words = normalizeText(text).split(' ').filter(Boolean);
  const split = words.flatMap((word) =>
    word.split(/(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])/).filter(Boolean),
  );
  return [...new Set([...words, ...split])];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Every searchable text of a tag (name, address, OPC UA path/description, group). */
export function tagText(tag: MatchableTag): string {
  const config = record(tag.config);
  const extra = [
    config.description,
    config.displayName,
    config.browseName,
    config.area,
    config.category,
    config.categoryName,
    config.group,
    Array.isArray(config.path) ? config.path.join(' ') : config.path,
  ].filter((part): part is string => typeof part === 'string');
  return [tag.name, tag.address, ...extra].join(' ');
}

export function isBoolType(dataType: string) {
  return /bool|bit|coil|discrete|digital/i.test(dataType);
}

export function isNumberType(dataType: string) {
  return /int|float|double|real|word|dword|decimal|number|uint|short|long|byte/i.test(
    dataType,
  );
}

function hasKeyword(
  tagTokens: Set<string>,
  normalized: string,
  compact: string,
  keyword: string,
) {
  if (keyword.includes(' ')) return ` ${normalized} `.includes(` ${keyword} `);
  if (tagTokens.has(keyword)) return true;
  // "P101Run", "BOM1_CHAY": the keyword ends the compact name.
  return keyword.length >= 3 && compact.endsWith(keyword);
}

/** Equipment words of a hint: "Bơm P-101" → ["bom","p101"], codes kept compact. */
export function equipmentKeys(hint: string): string[] {
  const words = normalizeText(hint).split(' ').filter(Boolean);
  const keys = new Set<string>();
  const compact = compactText(hint);
  if (/\d/.test(compact)) {
    // Codes: "p 101" / "p-101" / "p101" all become "p101".
    const code = normalizeText(hint).match(/[a-z]{1,4}\s?\d{1,5}[a-z]?/g);
    code?.forEach((item) => keys.add(item.replace(/\s/g, '')));
    words.filter((word) => /\d/.test(word)).forEach((word) => keys.add(word));
  }
  if (!keys.size)
    words.filter((word) => word.length >= 2).forEach((word) => keys.add(word));
  return [...keys];
}

/**
 * Candidates for one role, best first. With an equipment hint, tags that do
 * not mention the equipment are strongly demoted.
 */
export function matchRole(
  tags: readonly MatchableTag[],
  role: TagRole,
  options: {
    equipment?: string;
    limit?: number;
    excludeIds?: ReadonlySet<string>;
  } = {},
): TagCandidate[] {
  const spec = TAG_ROLES[role];
  const keys = options.equipment ? equipmentKeys(options.equipment) : [];
  const results: TagCandidate[] = [];
  for (const tag of tags) {
    if (options.excludeIds?.has(tag.id)) continue;
    const text = tagText(tag);
    const normalized = normalizeText(text);
    const compact = compactText(text);
    const tagTokens = new Set(tokens(text));
    const reasons: string[] = [];
    let score = 0;

    const keyword = spec.keywords.find((item) =>
      hasKeyword(tagTokens, normalized, compact, item),
    );
    if (keyword) {
      score += 4;
      reasons.push(`từ khóa "${keyword}"`);
    }
    if (
      spec.units &&
      tag.unit &&
      spec.units.includes(tag.unit.trim().toLowerCase())
    ) {
      score += 2;
      reasons.push(`đơn vị ${tag.unit}`);
    }
    if (spec.kind === 'bool') {
      if (isBoolType(tag.dataType)) {
        score += 2;
        reasons.push('kiểu bool');
      } else if (isNumberType(tag.dataType) && !/int|word/i.test(tag.dataType))
        score -= 3;
    } else if (spec.kind === 'number') {
      if (isNumberType(tag.dataType) && !isBoolType(tag.dataType)) {
        score += 1;
      } else if (isBoolType(tag.dataType)) score -= 4;
    }
    if (keys.length) {
      const hits = keys.filter(
        (key) =>
          tagTokens.has(key) || (key.length >= 3 && compact.includes(key)),
      );
      if (hits.length) {
        score += 3 + hits.length;
        reasons.push(`thiết bị ${hits.join(', ')}`);
      } else score = score * 0.3 - 1;
    }
    if (!keyword && role !== 'value') score -= 2;
    if (score <= 0) continue;
    results.push({
      tagId: tag.id,
      name: tag.name,
      score: Math.round(score * 10) / 10,
      confidence: Math.max(
        0,
        Math.min(1, Math.round((score / 11) * 100) / 100),
      ),
      reasons,
    });
  }
  return results
    .sort(
      (left, right) =>
        right.score - left.score || left.name.localeCompare(right.name),
    )
    .slice(0, options.limit ?? 5);
}

/**
 * Best tag per role, each tag used at most once. Roles without a candidate
 * above `minConfidence` are reported as missing.
 */
export function matchRoles(
  tags: readonly MatchableTag[],
  roles: readonly TagRole[],
  options: {
    equipment?: string;
    minConfidence?: number;
    candidates?: number;
  } = {},
) {
  const used = new Set<string>();
  const min = options.minConfidence ?? 0.45;
  const result: Record<
    string,
    { best?: TagCandidate; candidates: TagCandidate[] }
  > = {};
  for (const role of roles) {
    const candidates = matchRole(tags, role, {
      equipment: options.equipment,
      limit: options.candidates ?? 3,
      excludeIds: used,
    });
    const best =
      candidates[0] && candidates[0].confidence >= min
        ? candidates[0]
        : undefined;
    if (best) used.add(best.tagId);
    result[role] = { best, candidates };
  }
  return result;
}
