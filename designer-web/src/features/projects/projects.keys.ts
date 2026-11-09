export const projectKeys = {
  all: ['projects'] as const,
  list: () => [...projectKeys.all, 'list'] as const,
  detail: (projectId: string) => [...projectKeys.all, 'detail', projectId] as const,
  /** Published snapshot served to runtime. */
  publication: (projectId: string) => [...projectKeys.detail(projectId), 'publication'] as const,
  /** Dedicated HTTP runtime port and valid range. */
  runtimePort: (projectId: string) => [...projectKeys.detail(projectId), 'runtime-port'] as const,
  /** Releases (build jobs) of a project. */
  releases: (projectId: string) => [...projectKeys.detail(projectId), 'releases'] as const,
  release: (projectId: string, releaseId: string) => [...projectKeys.releases(projectId), releaseId] as const,
  members: (projectId: string) => [...projectKeys.detail(projectId), 'members'] as const,
  memberCandidates: (projectId: string, username?: string) =>
    [...projectKeys.detail(projectId), 'member-candidates', ...(username ? [username] : [])] as const,
  localization: (projectId: string) => [...projectKeys.detail(projectId), 'localization'] as const,
  languages: (projectId: string) => [...projectKeys.localization(projectId), 'languages'] as const,
  translations: (projectId: string) => [...projectKeys.localization(projectId), 'translations'] as const,
  translationPages: (projectId: string, pageSize: number) =>
    [...projectKeys.translations(projectId), 'pages', pageSize] as const,
  allTranslations: (projectId: string) => [...projectKeys.translations(projectId), 'all'] as const,
  glossary: (projectId: string) => [...projectKeys.localization(projectId), 'glossary'] as const,
}
