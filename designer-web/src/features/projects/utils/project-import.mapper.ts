import { UNMAPPED_DATASOURCE, type ProjectImportFormValues } from '../schemas/project-import.schema'
import type { ProjectImportCommitPayload, ProjectImportPreview } from '../types'

/** Form defaults: the package's project name and the suggested connection of each source connection. */
export function toProjectImportFormValues(preview: ProjectImportPreview): ProjectImportFormValues {
  return {
    name: preview.project.name,
    code: '',
    mappings: Object.fromEntries(
      preview.datasources.map((datasource) => [datasource.id, datasource.suggestedTargetId ?? UNMAPPED_DATASOURCE]),
    ),
  }
}

export function toProjectImportPayload(values: ProjectImportFormValues): ProjectImportCommitPayload {
  const code = values.code?.trim()
  return {
    name: values.name.trim(),
    ...(code ? { code } : {}),
    datasourceMappings: Object.entries(values.mappings).map(([sourceId, targetId]) => ({
      sourceId,
      targetId: targetId === UNMAPPED_DATASOURCE ? null : targetId,
    })),
  }
}
