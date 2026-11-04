import { createContext, useContext } from 'react'
import type { ActionContext } from '../utils/execute-action.utils'

/**
 * SCADA actions of a running screen (ACK_ALARMS, NOTIFY, SET_LANGUAGE).
 * Provided by the runtime and the designer preview; absent on the design
 * canvas and thumbnails, where these actions do nothing.
 */
export type RuntimeActions = Required<Pick<ActionContext, 'onAcknowledgeAlarms' | 'onNotify' | 'onSetLanguage'>>

export const RuntimeActionsContext = createContext<RuntimeActions | null>(null)

export function useRuntimeActions(): RuntimeActions | null {
  return useContext(RuntimeActionsContext)
}
