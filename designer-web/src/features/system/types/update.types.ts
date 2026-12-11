export interface SystemUpdateArtifact {
  filename: string
  url: string
  sha256?: string
  size?: number
}

export interface SystemUpdateReport {
  configured: boolean
  reachable: boolean
  manifestUrl: string
  currentVersion: string
  platform: string
  hasUpdate: boolean
  latestVersion?: string
  releasedAt?: string
  notes?: string
  recommendedDownload?: SystemUpdateArtifact
  downloads: Record<string, SystemUpdateArtifact>
  checkedAt: string
  error?: string
}
