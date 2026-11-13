import { DEFAULT_PROJECT_SCREEN_SIZE, INDUSTRIAL_PRESETS } from '../constants'
import type { ProjectFormValues, ProjectSettingsFormValues, ProjectSettingsValues } from '../schemas'
import type { Project, ProjectPayload } from '../types'
import { normalizeProjectThumbnail } from './project-image.utils'

export function toProjectSettingsValues(project: Project): ProjectSettingsFormValues {
  return {
    name: project.name || '',
    description: project.description || '',
    screenWidth: project.screenWidth || DEFAULT_PROJECT_SCREEN_SIZE.width,
    screenHeight: project.screenHeight || DEFAULT_PROJECT_SCREEN_SIZE.height,
    screenTheme: project.screenTheme === 'dark' ? 'dark' : 'light',
    screenBackground: project.screenBackground || '',
    runtimeFaviconUrl: project.runtimeFaviconUrl || '',
  }
}

/** An empty description or background is sent as such, so clearing it works like in the project dialog. */
export function toProjectSettingsPayload(values: ProjectSettingsValues): Partial<ProjectPayload> {
  const { name, description, screenWidth, screenHeight, screenTheme, screenBackground, runtimeFaviconUrl } = values
  return { name, description, screenWidth, screenHeight, screenTheme, screenBackground, runtimeFaviconUrl }
}

/** Form values for editing `project`, or a new project with the preset thumbnail at `presetIndex`. */
export function toProjectFormValues(project: Project | null, presetIndex = 0): ProjectFormValues {
  if (!project) {
    return {
      name: '',
      code: '',
      description: '',
      status: 'STOPPED',
      thumbnailUrl: INDUSTRIAL_PRESETS[presetIndex % INDUSTRIAL_PRESETS.length].thumb,
    }
  }
  return {
    name: project.name,
    code: project.code || '',
    description: project.description || '',
    status: project.status === 'RUNNING' ? 'RUNNING' : 'STOPPED',
    thumbnailUrl: normalizeProjectThumbnail(project.thumbnailUrl) || INDUSTRIAL_PRESETS[0].thumb,
  }
}

/** A blank code lets the server generate one. */
export function toCreateProjectPayload({
  name,
  code,
  description,
  status,
  thumbnailUrl,
}: ProjectFormValues): ProjectPayload {
  return { name, code: code || undefined, description, status, thumbnailUrl }
}

/** The code cannot change after creation. */
export function toUpdateProjectPayload({ name, description, status, thumbnailUrl }: ProjectFormValues): ProjectPayload {
  return { name, description, status, thumbnailUrl }
}
