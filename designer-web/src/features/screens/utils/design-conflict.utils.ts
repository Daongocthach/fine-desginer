import { ApiError } from '@/services/api'

/** Code of the 409 returned when a design save is based on an outdated `designVersion`. */
export const DESIGN_VERSION_CONFLICT = 'DESIGN_VERSION_CONFLICT'

/** True when the server rejected a design save because the screen changed elsewhere. */
export function isDesignVersionConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.code === DESIGN_VERSION_CONFLICT
}

/** True when the save was rejected due to client validation (400 or 422) and should not auto-retry. */
export function isClientValidationError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 400 || error.status === 422
  }
  const status = (error as { status?: unknown })?.status
  return status === 400 || status === 422
}
