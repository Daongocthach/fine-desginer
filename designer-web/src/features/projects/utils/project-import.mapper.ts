import { CREATE_DATASOURCE, type ProjectImportFormValues } from '../schemas/project-import.schema'
import type { ProjectImportCommitPayload, ProjectImportPreview } from '../types'

/**
 * Form defaults: the package's project name, and a new connection in the
 * imported project for every package connection (connections are never shared
 * between projects).
 */
export function toProjectImportFormValues(preview: ProjectImportPreview): ProjectImportFormValues {
  return {
    name: preview.project.name,
    code: '',
    mappings: Object.fromEntries(preview.datasources.map((datasource) => [datasource.id, CREATE_DATASOURCE])),
  }
}

export function toProjectImportPayload(values: ProjectImportFormValues): ProjectImportCommitPayload {
  const code = values.code?.trim()
  return {
    name: values.name.trim(),
    ...(code ? { code } : {}),
    datasourceMappings: Object.entries(values.mappings).map(([sourceId, choice]) =>
      choice === CREATE_DATASOURCE ? { sourceId, createConnection: true as const } : { sourceId, targetId: null },
    ),
  }
}
