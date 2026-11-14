import { createContext, useContext } from 'react'

/** A write the operator may have to confirm first. */
export interface WidgetWriteRequest {
  /** Widget name shown in the default confirmation text. */
  name: string
  /** Value about to be written, as shown in the UI. */
  value: unknown
  /** Ask before writing; without it the request is granted at once. */
  confirm?: boolean
  /** Confirmation text; a default text when empty. */
  message?: string
  /** Dialog title / button labels; defaults when empty. */
  title?: string
  confirmLabel?: string
  cancelLabel?: string
}

/** Resolves true when the write may go ahead, false when the operator cancelled. */
export type RequestWidgetWrite = (request: WidgetWriteRequest) => Promise<boolean>

const grantAll: RequestWidgetWrite = () => Promise.resolve(true)

/** Provided by `WidgetWriteGuardProvider` (preview and runtime). */
export const WidgetWriteGuardContext = createContext<RequestWidgetWrite>(grantAll)

/** Write confirmation of the page; without a provider (designer canvas) every write is granted. */
export function useWidgetWriteGuard(): RequestWidgetWrite {
  return useContext(WidgetWriteGuardContext)
}
