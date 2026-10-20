/** Static route paths. Use `paths` for routes with parameters. */
export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  dashboard: '/dashboard',
  projects: '/projects',
  newProject: '/projects/new',
  users: '/users',
  roles: '/roles',
  connections: '/connections',
  apiDocs: '/api-docs',
  systemHealth: '/system-health',
  auditLogs: '/audit-logs',
  settings: '/settings',
  helpCenter: '/settings/help',
  feedback: '/settings/feedback',
  terms: '/settings/terms',
  privacy: '/settings/privacy',
  deviceInfo: '/settings/device-info',
  accessTokens: '/settings/access-tokens',
  profile: '/profile',
  scadaDemo: '/scada-demo',
} as const

/** Route patterns registered in the router. */
export const ROUTE_PATTERNS = {
  project: '/projects/:projectId',
  projectDashboard: '/projects/:projectId/dashboard',
  projectDatabase: '/projects/:projectId/database',
  projectScreens: '/projects/:projectId/screens',
  projectDataSources: '/projects/:projectId/data-sources',
  designer: '/designer/:screenId',
  preview: '/preview/:screenId',
  runtime: '/runtime/:projectId',
  runtimeScreen: '/runtime/:projectId/:screenId',
} as const

/** Builders for routes with parameters. */
export const paths = {
  project: (projectId: string) => `/projects/${projectId}`,
  projectDashboard: (projectId: string) => `/projects/${projectId}/dashboard`,
  projectDatabase: (projectId: string) => `/projects/${projectId}/database`,
  designer: (screenId: string) => `/designer/${screenId}`,
  preview: (screenId: string) => `/preview/${screenId}`,
  runtime: (projectId: string, screenId?: string) =>
    screenId ? `/runtime/${projectId}/${screenId}` : `/runtime/${projectId}`,
}
