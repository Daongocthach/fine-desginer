import { useCallback } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Project } from '../types'
import { projectEntryPath } from '../utils/project-list.utils'

const INTERACTIVE_SELECTOR = 'button, a, input, [role="button"], [role="menuitem"]'

/**
 * Click and Enter handlers that open a project from its row or card. Clicks on
 * nested controls, modified clicks and non-primary buttons are ignored.
 */
export function useProjectOpenHandlers(enabled: boolean) {
  const navigate = useNavigate()

  const onClick = useCallback(
    (event: MouseEvent, project: Project) => {
      if (!enabled || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
        return
      if ((event.target as HTMLElement | null)?.closest(INTERACTIVE_SELECTOR)) return
      navigate(projectEntryPath(project))
    },
    [enabled, navigate],
  )

  const onKeyDown = useCallback(
    (event: KeyboardEvent, project: Project) => {
      if (enabled && event.key === 'Enter' && event.target === event.currentTarget) navigate(projectEntryPath(project))
    },
    [enabled, navigate],
  )

  return { onClick, onKeyDown }
}
