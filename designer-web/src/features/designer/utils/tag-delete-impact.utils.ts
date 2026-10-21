import type { TagUsageReport } from '../services/tag-usages.service'

/** What deleting a tag does to the project, from its usage report. */
export interface TagDeleteImpact {
  /** Places that use the tag. */
  total: number
  /** Screens with at least one of them. */
  screens: number
  /** Bindings to the tag: removed from the screens with the tag. */
  bindings: number
  /** Formulas, writes, scripts, events, popup parameters, text and config: left as broken references. */
  others: number
}

export function tagDeleteImpact(report: TagUsageReport, tagId: string): TagDeleteImpact {
  const id = tagId.toLowerCase()
  const usages = report.usages.filter((usage) => usage.tagId.toLowerCase() === id)
  const bindings = usages.filter((usage) => usage.kind === 'binding').length
  return {
    total: usages.length,
    screens: new Set(usages.map((usage) => usage.screenId).filter(Boolean)).size,
    bindings,
    others: usages.length - bindings,
  }
}
