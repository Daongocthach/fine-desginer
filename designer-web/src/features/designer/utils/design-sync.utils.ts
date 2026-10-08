import type { DesignerState } from '../stores/designer.reducer'

/** No local edits, save or AI apply in flight: loading the stored design loses nothing. */
export function isDesignerDocumentClean(
  state: Pick<DesignerState, 'saveState' | 'documentLocked' | 'saveConflict'>,
): boolean {
  return (state.saveState === 'idle' || state.saveState === 'saved') && !state.documentLocked && !state.saveConflict
}

/** True when the stored design is newer than the one this editor holds and can be loaded without losing edits. */
export function shouldLoadRemoteDesign(
  remoteVersion: number | undefined,
  state: Pick<DesignerState, 'saveState' | 'documentLocked' | 'saveConflict' | 'serverVersion'>,
): boolean {
  return remoteVersion !== undefined && remoteVersion > state.serverVersion && isDesignerDocumentClean(state)
}
