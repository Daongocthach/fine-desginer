import { normalizeSearchText } from '@/features/settings/utils/search.utils'
import type { TextTemplateConfig } from '../../types'
import { TEXT_TEMPLATE_ALIAS_MAX_LENGTH } from './text-template.constants'
import { templateAliases } from './text-template.resolver.utils'

const ALIAS_BASE_MAX_LENGTH = 40
const DEFAULT_ALIAS = 'tag'

/** `Nhiệt độ lò` → `nhiet_do_lo`; `Plant.Oven.Temperature` → `plant_oven_temperature`; nothing usable → `tag`. */
export function aliasBaseFromName(name: string): string {
  const base = normalizeSearchText(name)
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, ALIAS_BASE_MAX_LENGTH)
    .replace(/_+$/g, '')
  if (!base) return DEFAULT_ALIAS
  return /^[0-9]/.test(base) ? `${DEFAULT_ALIAS}_${base}`.slice(0, TEXT_TEMPLATE_ALIAS_MAX_LENGTH) : base
}

/**
 * Alias for inserting `tag` into the template. A tag that is already linked
 * keeps its alias; otherwise the alias comes from the tag name and never
 * collides with another link or with an alias already written in the source.
 */
export function aliasForTag(
  template: Pick<TextTemplateConfig, 'source' | 'variables'>,
  tag: { id: string; name: string },
) {
  const existing = template.variables.find((variable) => variable.tagId === tag.id)
  const used = new Set(templateAliases(template.source))
  if (existing) return existing.alias
  const taken = new Set([...used, ...template.variables.map((variable) => variable.alias)])
  const base = aliasBaseFromName(tag.name)
  if (!taken.has(base)) return base
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base}_${suffix}`
    if (!taken.has(candidate)) return candidate
  }
}
