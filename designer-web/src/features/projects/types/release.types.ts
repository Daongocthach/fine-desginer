/**
 * Build status of a release (the release is the build job):
 * QUEUED → BUILDING → READY | FAILED. LEGACY releases were published before
 * release builds; runtime still serves them with the shared Runtime template.
 */
export type ReleaseStatus = 'QUEUED' | 'BUILDING' | 'READY' | 'FAILED' | 'LEGACY'

export interface ProjectRelease {
  id: string
  projectId: string
  sequence: number
  version: string
  format: number
  note: string | null
  createdById: string | null
  createdAt: string
  status: ReleaseStatus
  buildAttempts: number
  /** Build error without server details (FAILED only). */
  buildError: string | null
  buildQueuedAt: string | null
  buildStartedAt: string | null
  buildFinishedAt: string | null
  runtimeVersion: string | null
  /** Bytes of the built package. */
  artifactSize: number | null
  /** The release runtime serves. */
  active: boolean
  /** READY releases can be downloaded as a project package. */
  exportable: boolean
}

/** Latest release on the project (list/detail responses). */
export interface ProjectReleaseSummary {
  id: string
  version: string
  status: ReleaseStatus
  createdAt: string
}

export interface ActivateReleaseResult {
  id: string
  version: string
  status: ReleaseStatus
  active: true
}
