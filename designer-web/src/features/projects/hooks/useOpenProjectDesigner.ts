import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { paths, ROUTES } from '@/constants/routes'
import { readProjectPanelIntent } from '@/features/designer/utils/project-nav.utils'
import { DEFAULT_SCREEN } from '@/features/screens/constants'
import { useCreateScreen, useProjectScreens } from '@/features/screens/hooks'
import { getErrorMessage } from '@/services/api'
import { useProject } from './useProjects'

/**
 * Opens the startup screen of a project in the designer. A project without
 * screens gets a default startup screen first. Returns the error to show when
 * the project cannot be opened.
 */
export function useOpenProjectDesigner(projectId?: string) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const projectQuery = useProject(projectId)
  const screensQuery = useProjectScreens(projectId)
  const { mutateAsync: createScreen } = useCreateScreen()
  const [createError, setCreateError] = useState('')
  // Guards against opening twice (StrictMode effects, refetches while navigating).
  const started = useRef(false)
  const intentRef = useRef(readProjectPanelIntent(location.state))
  const project = projectQuery.data
  const screens = screensQuery.data

  useEffect(() => {
    if (!projectId) {
      navigate(ROUTES.projects, { replace: true })
      return
    }
    if (!project || !screens || started.current) return
    started.current = true

    const designerState = intentRef.current
      ? { projectPanel: intentRef.current }
      : undefined

    const startup = screens.find((screen) => screen.isStartup) ?? screens[0]
    if (startup) {
      navigate(paths.designer(startup.id), {
        replace: true,
        state: designerState,
      })
      return
    }
    createScreen({
      projectId,
      name: DEFAULT_SCREEN.name,
      width: project.screenWidth || DEFAULT_SCREEN.width,
      height: project.screenHeight || DEFAULT_SCREEN.height,
      isStartup: true,
    })
      .then((screen) =>
        navigate(paths.designer(screen.id), {
          replace: true,
          state: designerState,
        }),
      )
      .catch((error: unknown) => {
        started.current = false
        setCreateError(getErrorMessage(error, t('projects.openProjectError')))
      })
  }, [createScreen, navigate, project, projectId, screens, t])

  const queryError = screensQuery.error ?? projectQuery.error
  return { error: createError || (queryError ? getErrorMessage(queryError, t('projects.openProjectError')) : '') }
}
