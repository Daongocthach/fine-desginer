import { paths } from '@/constants/routes'

/**
 * Normalizes a hostname for HTTP URLs.
 * Wraps IPv6 addresses in brackets if they are not already bracketed (RFC 3986).
 */
export function formatRuntimeHost(hostname?: string): string {
  const rawHost =
    hostname ?? (typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost')
  const host = rawHost.trim()
  if (host.includes(':') && !(host.startsWith('[') && host.endsWith(']'))) {
    return `[${host}]`
  }
  return host
}

/**
 * Returns formatted host:port string (e.g. `192.168.1.10:9001` or `[::1]:9001`),
 * or null if no runtime port is assigned.
 */
export function formatRuntimeHostPort(
  project: { runtimePort?: number | null } | null | undefined,
  hostname?: string,
): string | null {
  if (project?.runtimePort == null) return null
  return `${formatRuntimeHost(hostname)}:${project.runtimePort}`
}

/**
 * Returns the public URL to open a published runtime.
 * If the project has an assigned `runtimePort`, returns `http://<hostname>:<port>/` (IPv6 bracketed).
 * Otherwise falls back to the legacy pathname `/runtime/<projectId>`.
 */
export function runtimePublicUrl(
  project: { id?: string; runtimePort?: number | null } | null | undefined,
  hostname?: string,
): string {
  if (project?.runtimePort != null) {
    return `http://${formatRuntimeHostPort(project, hostname)}/`
  }
  return paths.runtime(project?.id ?? '')
}
