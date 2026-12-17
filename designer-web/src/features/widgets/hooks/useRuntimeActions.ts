import { createContext, useContext } from 'react'
import type { ActionContext } from '../utils/execute-action.utils'

/**
 * Runtime actions of a running screen (ACK_ALARMS, NOTIFY, SET_LANGUAGE, FOCUS_3D).
 * Provided by the runtime and the designer preview; absent on the design
 * canvas and thumbnails, where these actions do nothing.
 */
export type RuntimeActions = Required<
  Pick<ActionContext, 'onAcknowledgeAlarms' | 'onNotify' | 'onSetLanguage' | 'onFocus3D'>
>

export const RuntimeActionsContext = createContext<RuntimeActions | null>(null)

export function useRuntimeActions(): RuntimeActions | null {
  return useContext(RuntimeActionsContext)
}
