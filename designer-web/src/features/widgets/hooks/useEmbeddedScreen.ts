import { createContext, useContext, type ReactNode } from 'react'
import type { DesignerWidget } from '../types'

/** Size and look of a screen shown inside a container. */
export interface EmbeddedScreenInfo {
  width: number
  height: number
  background?: string
  theme?: 'light' | 'dark'
}

export interface EmbeddedScreenRenderArgs {
  screenId: string
  widgets: DesignerWidget[]
  width: number
  height: number
  key: string
}

export interface EmbeddedScreenContextValue {
  /** Widgets of a screen, when the surrounding view has them (runtime, preview). */
  getScreenWidgets?: (screenId: string) => DesignerWidget[] | undefined
  /** Size and look of a screen, when the surrounding view has them (runtime, preview). */
  getScreenInfo?: (screenId: string) => EmbeddedScreenInfo | undefined
  /** Renders a nested interactive canvas of a screen (provided by RuntimeWidgetCanvas). */
  renderScreen?: (args: EmbeddedScreenRenderArgs) => ReactNode
  /** Screens on the embedding path, from the root screen to the one holding the rendering widget. */
  path: readonly string[]
}

const ROOT_EMBEDDED_SCREEN: EmbeddedScreenContextValue = { path: [] }

export const EmbeddedScreenContext = createContext<EmbeddedScreenContextValue>(ROOT_EMBEDDED_SCREEN)

export function useEmbeddedScreen(): EmbeddedScreenContextValue {
  return useContext(EmbeddedScreenContext)
}
