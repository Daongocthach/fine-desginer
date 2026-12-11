import { DEFAULT_PROJECT_ICON, DEFAULT_PROJECT_SCREEN_SIZE } from '../constants'
import type { ProjectFormValues, ProjectSettingsFormValues, ProjectSettingsValues } from '../schemas'
import type { Project, ProjectPayload } from '../types'
import { normalizeProjectThumbnail } from './project-image.utils'
import { toHmiThemeFormValues, toHmiThemePayload, type HmiThemeFormValues } from './project-theme.utils'

export function toProjectSettingsValues(project: Project): ProjectSettingsFormValues {
  return {
    name: project.name || '',
    description: project.description || '',
    screenWidth: project.screenWidth || DEFAULT_PROJECT_SCREEN_SIZE.width,
    screenHeight: project.screenHeight || DEFAULT_PROJECT_SCREEN_SIZE.height,
    screenTheme: project.screenTheme === 'dark' ? 'dark' : 'light',
    screenBackground: project.screenBackground || '',
    runtimeFaviconUrl: project.runtimeFaviconUrl || '',
    runtimeSimulation: project.runtimeSimulation === true,
    hmiTheme: toHmiThemeFormValues(project.hmiTheme),
  }
}

/** An empty description or background is sent as such, so clearing it works like in the project dialog. */
export function toProjectSettingsPayload(values: ProjectSettingsValues): Partial<ProjectPayload> {
  const { name, description, screenWidth, screenHeight, screenTheme, screenBackground, runtimeFaviconUrl, runtimeSimulation } =
    values
  const hmiTheme = toHmiThemePayload(values.hmiTheme as HmiThemeFormValues)
  return {
    name,
    description,
    screenWidth,
    screenHeight,
    screenTheme,
    screenBackground,
    runtimeFaviconUrl,
    runtimeSimulation,
    hmiTheme,
  }
}

/** Form values for editing `project`, or a new project with the default icon. */
export function toProjectFormValues(project: Project | null): ProjectFormValues {
  if (!project) {
    return {
      name: '',
      code: '',
      description: '',
      status: 'STOPPED',
      thumbnailUrl: DEFAULT_PROJECT_ICON,
    }
  }
  return {
    name: project.name,
    code: project.code || '',
    description: project.description || '',
    status: project.status === 'RUNNING' ? 'RUNNING' : 'STOPPED',
    thumbnailUrl: normalizeProjectThumbnail(project.thumbnailUrl) || DEFAULT_PROJECT_ICON,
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

/** The code cannot change after creation; the status is changed by Start / Stop, not here. */
export function toUpdateProjectPayload({ name, description, thumbnailUrl }: ProjectFormValues): ProjectPayload {
  return { name, description, thumbnailUrl }
}
