import { createContext, useCallback, useContext, useMemo, useState } from 'react'

/**
 * Open/closed state of the collapsible groups of the right sidebar. It lives in
 * `DesignerRightSidebar`, inside the `DesignerProvider` of one screen, so it
 * survives selection and tab changes and starts over on another screen.
 */
export interface InspectorSectionsState {
  openSections: Readonly<Record<string, boolean>>
  setSectionOpen: (id: string, open: boolean) => void
}

export const InspectorSectionsContext = createContext<InspectorSectionsState | null>(null)

export function useInspectorSectionsState(): InspectorSectionsState {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({})
  const setSectionOpen = useCallback(
    (id: string, open: boolean) =>
      setOpenSections((current) => (current[id] === open ? current : { ...current, [id]: open })),
    [],
  )
  return useMemo(() => ({ openSections, setSectionOpen }), [openSections, setSectionOpen])
}

/** Whether the group `id` is open; falls back to local state outside the sidebar (e.g. in tests). */
export function useInspectorSection(id: string, defaultOpen: boolean): [boolean, (open: boolean) => void] {
  const context = useContext(InspectorSectionsContext)
  const [localOpen, setLocalOpen] = useState(defaultOpen)
  if (!context) return [localOpen, setLocalOpen]
  return [context.openSections[id] ?? defaultOpen, (open: boolean) => context.setSectionOpen(id, open)]
}
