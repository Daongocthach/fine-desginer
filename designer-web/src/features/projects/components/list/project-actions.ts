import type { Project } from '../../types'

/** Actions a project manager can take from the list; the page opens the matching dialog. */
export type ProjectAction =
  'members' | 'edit' | 'toggleStatus' | 'publish' | 'releases' | 'archive' | 'restore' | 'delete'

export type ProjectActionHandler = (action: ProjectAction, project: Project) => void
