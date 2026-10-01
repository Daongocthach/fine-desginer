export type HelpGuideId = 'firstProject' | 'designScreen' | 'connectData' | 'publishRun'

export interface HelpGuide {
  id: HelpGuideId
  title: string
  description: string
  steps: string[]
}

export type HelpFaqCategoryId = 'gettingStarted' | 'designing' | 'data' | 'running' | 'account'

export interface HelpFaqItem {
  id: string
  question: string
  answer: string
}

export interface HelpFaqCategory {
  id: HelpFaqCategoryId
  title: string
  items: HelpFaqItem[]
}

export type DesignerShortcutId =
  | 'save'
  | 'undo'
  | 'redo'
  | 'copyPaste'
  | 'duplicate'
  | 'selectAll'
  | 'delete'
  | 'clearSelection'
  | 'nudge'
  | 'nudgeLarge'
  | 'zoom'
  | 'zoomReset'
  | 'zoomWheel'
  | 'leftSidebar'
  | 'rightSidebar'

/**
 * Key tokens of a shortcut. `Mod` is ⌘ on Apple devices and Ctrl elsewhere;
 * `arrows` and `wheel` are translated.
 */
export type ShortcutKey = 'Mod' | 'Shift' | 'Esc' | 'Delete' | 'Backspace' | 'arrows' | 'wheel' | (string & {})

export interface DesignerShortcut {
  id: DesignerShortcutId
  /** Alternative key combinations, each pressed together. */
  combos: ShortcutKey[][]
}

export interface HelpCenterContent {
  guides: HelpGuide[]
  faq: HelpFaqCategory[]
  shortcuts: Record<DesignerShortcutId, string>
}

export type LegalDocumentKey = 'terms' | 'privacy'

export interface LegalSection {
  id: string
  title: string
  paragraphs: string[]
  items?: string[]
}

export interface LegalDocumentContent {
  intro: string
  sections: LegalSection[]
}
