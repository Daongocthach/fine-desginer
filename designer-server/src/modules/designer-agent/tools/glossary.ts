import {
  GLOSSARY_TEXT_MAX_LENGTH,
  extractTranslatableValues,
} from '../../../common/localization/widget-localization';

/**
 * Screen translation through the project glossary: widget texts become
 * `{t.key}` tokens (designer-web `project-glossary.utils.ts`) and the glossary
 * holds the text of each key per language.
 */

export interface GlossaryTerm {
  key: string;
  texts: Record<string, string>;
}

/** AI translation of glossary sources into one locale: key → text (missing = failed). */
export type AgentTranslator = (
  items: { key: string; source: string }[],
  locale: string,
) => Promise<Map<string, string>>;

/** New glossary keys one request may add. */
export const MAX_NEW_TERMS = 500;

const TOKEN = /^\s*\{t\.([A-Za-z_][\w.-]{0,99})\}\s*$/;
/** Units stay as written ("°C", "m³/h", "rpm"). */
const KEPT_PROPERTIES = new Set(['unit']);

/** Readable key of a text: "Bắt đầu" → "bat_dau", unique among `taken`. */
export function glossaryKey(text: string, taken: ReadonlySet<string>) {
  let base = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60)
    .replace(/_+$/, '');
  if (!base) base = 'text';
  if (/^\d/.test(base)) base = `t_${base}`;
  let key = base;
  for (let index = 2; taken.has(key); index += 1) key = `${base}_${index}`;
  return key;
}

export interface TranslationPlan {
  /** Widget texts that become `{t.key}`. */
  replacements: { widgetId: string; property: string; key: string }[];
  /** New keys and their default-language text. */
  newTerms: Map<string, string>;
  /** Keys (new or existing) and the target locales they lack, with the text to translate. */
  fill: Map<string, { source: string; locales: string[] }>;
  reused: number;
  /** Texts left as they are, with the reason. */
  skipped: { widget: string; property: string; reason: string }[];
  /** `{t.key}` naming no glossary term. */
  unknownKeys: string[];
  /** Texts not converted because the new-key limit was reached. */
  remaining: number;
}

/**
 * What translating these widgets needs: plain texts reuse a term with the
 * same default text or get a new key, and every key used lists the target
 * languages it still lacks. Texts with placeholders (tags, templates) and
 * texts without letters are left alone.
 */
export function planTranslation(input: {
  widgets: {
    id?: string;
    name: string;
    locked?: boolean;
    config?: Record<string, unknown>;
  }[];
  terms: readonly GlossaryTerm[];
  defaultLocale: string;
  targetLocales: readonly string[];
  maxNewTerms?: number;
}): TranslationPlan {
  const { defaultLocale, targetLocales } = input;
  const maxNew = input.maxNewTerms ?? MAX_NEW_TERMS;
  const terms = new Map(input.terms.map((term) => [term.key, term.texts]));
  const byText = new Map<string, string>();
  for (const term of input.terms) {
    const text = term.texts[defaultLocale]?.trim().toLowerCase();
    if (text && !byText.has(text)) byText.set(text, term.key);
  }
  const taken = new Set(terms.keys());
  const plan: TranslationPlan = {
    replacements: [],
    newTerms: new Map(),
    fill: new Map(),
    reused: 0,
    skipped: [],
    unknownKeys: [],
    remaining: 0,
  };
  const needs = (key: string, source: string) => {
    const texts = terms.get(key) ?? {};
    const locales = targetLocales.filter((locale) => !texts[locale]?.trim());
    if (locales.length && !plan.fill.has(key))
      plan.fill.set(key, { source, locales });
  };

  for (const widget of input.widgets) {
    for (const { property, value } of extractTranslatableValues(
      widget.config ?? {},
    )) {
      const text = value.trim();
      if (!text || KEPT_PROPERTIES.has(property.split('.').pop()!)) continue;
      const token = TOKEN.exec(value)?.[1];
      if (token) {
        if (terms.has(token))
          needs(token, terms.get(token)![defaultLocale]?.trim() || token);
        else if (!plan.unknownKeys.includes(token))
          plan.unknownKeys.push(token);
        continue;
      }
      const skip = (reason: string) =>
        plan.skipped.push({ widget: widget.name, property, reason });
      if (!/\p{L}/u.test(text)) continue;
      if (widget.locked) {
        skip('widget đang khóa');
        continue;
      }
      if (text.includes('{')) {
        skip('có biến/placeholder {…}');
        continue;
      }
      if (text.length > GLOSSARY_TEXT_MAX_LENGTH) {
        skip(`dài hơn ${GLOSSARY_TEXT_MAX_LENGTH} ký tự`);
        continue;
      }
      let key = byText.get(text.toLowerCase());
      if (key) {
        if (!plan.newTerms.has(key)) plan.reused += 1;
      } else {
        if (plan.newTerms.size >= maxNew) {
          plan.remaining += 1;
          continue;
        }
        key = glossaryKey(text, taken);
        taken.add(key);
        byText.set(text.toLowerCase(), key);
        plan.newTerms.set(key, text);
        terms.set(key, { [defaultLocale]: text });
      }
      needs(key, terms.get(key)![defaultLocale]?.trim() || text);
      plan.replacements.push({ widgetId: widget.id!, property, key });
    }
  }
  return plan;
}
