import type { ProjectRelease, ReleaseStatus } from '../types'

/** Build still running: poll the release. */
export function isPendingRelease(status: ReleaseStatus | undefined): boolean {
  return status === 'QUEUED' || status === 'BUILDING'
}

/** Releases that can be served to runtime (rollback targets). */
export function isServableRelease(release: Pick<ProjectRelease, 'status'>): boolean {
  return release.status === 'READY' || release.status === 'LEGACY'
}

/** File name of a release package download. */
export function releasePackageFileName(projectCode: string, version: string): string {
  const safe = (value: string) => value.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'project'
  return `${safe(projectCode)}-${safe(version)}.zip`
}

/** Saves a downloaded file through a temporary object URL. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
