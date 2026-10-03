import { ApiError } from '@/services/api/api-error'

/** Release a Runtime build belongs to, read from the meta tags the server writes into its index.html. */
export interface RuntimeBuildMeta {
  /** Base URL of the release's static files, e.g. `/runtime-releases/<project>/<release>/`. */
  base: string
  projectId: string
  /** Empty for the shared template (releases published before release builds). */
  releaseId: string
}

/** dist/runtime-config.json of a release build. */
export interface RuntimeReleaseConfig {
  projectId: string
  releaseId: string
  version: string
  runtimeVersion: string
  /** `/uploads/...` URLs copied into `<base>media/`. */
  media: string[]
  /** `asset:<id>` -> `/uploads/...` URL. */
  assets: Record<string, string>
}

export function readRuntimeBuildMeta(doc: Pick<Document, 'querySelector'> = document): RuntimeBuildMeta {
  const meta = (name: string) =>
    doc.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.getAttribute('content')?.trim() ?? ''
  return {
    base: meta('fine-runtime-base'),
    projectId: meta('fine-runtime-project'),
    releaseId: meta('fine-runtime-release'),
  }
}

/**
 * Maps the upload URLs (and `asset:<id>` references) of a release to the copies
 * in its own dist, so an open tab keeps loading the files of the release it
 * shows. Unknown paths keep their normal resolution.
 */
export function createReleaseAssetRewriter(base: string, config: Pick<RuntimeReleaseConfig, 'media' | 'assets'>) {
  const media = new Set(config.media)
  const prefix = base.endsWith('/') ? base : `${base}/`
  return (path: string): string | undefined => {
    const url = config.assets[path] ?? path
    return media.has(url) ? `${prefix}media/${url.slice('/uploads/'.length)}` : undefined
  }
}

/** The server refused a request because the tab's release is no longer active. */
export function isReleaseOutdated(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'RELEASE_OUTDATED'
}

/** A different release than the one on screen is active (publish or rollback since the tab was opened). */
export function hasNewerRelease(activeReleaseId: string | null | undefined, shownReleaseId: string | undefined) {
  return Boolean(activeReleaseId && shownReleaseId && activeReleaseId !== shownReleaseId)
}
