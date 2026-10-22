import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { RouteFallback } from '@/common/components/feedback'
import { ROUTE_PATTERNS, ROUTES } from '@/constants/routes'
import { PermissionRoute } from '@/features/auth/components/PermissionRoute'
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute'
import { PERMISSIONS } from '@/features/auth/constants'
import RouteErrorPage from '@/pages/RouteErrorPage'

const pageImporters: Array<() => Promise<unknown>> = []

/** Queues a page chunk for background prefetch, so later clicks switch pages at once. */
function prefetchable<TModule>(importer: () => Promise<TModule>) {
  pageImporters.push(importer)
  return importer
}

const designerPage = lazy(prefetchable(() => import('@/pages/DesignerPage')))
const deviceInfoPage = lazy(prefetchable(() => import('@/pages/DeviceInfoPage')))
const accessTokensPage = lazy(prefetchable(() => import('@/pages/AccessTokensPage')))
const feedbackPage = lazy(prefetchable(() => import('@/pages/FeedbackPage')))
const helpCenterPage = lazy(prefetchable(() => import('@/pages/HelpCenterPage')))
const legalDocumentPage = lazy(prefetchable(() => import('@/pages/LegalDocumentPage')))
const liveDashboardPage = lazy(prefetchable(() => import('@/pages/LiveDashboardPage')))
const loginPage = lazy(prefetchable(() => import('@/pages/LoginPage')))
const newProjectPage = lazy(prefetchable(() => import('@/pages/NewProjectPage')))
const notFoundPage = lazy(prefetchable(() => import('@/pages/NotFoundPage')))
const placeholderPage = lazy(prefetchable(() => import('@/pages/PlaceholderPage')))
const auditLogsPage = lazy(prefetchable(() => import('@/pages/AuditLogsPage')))
const previewPage = lazy(prefetchable(() => import('@/pages/PreviewPage')))
const runtimePage = lazy(prefetchable(() => import('@/pages/RuntimePage')))
const profilePage = lazy(prefetchable(() => import('@/pages/ProfilePage')))
const projectDatabasePage = lazy(prefetchable(() => import('@/pages/ProjectDatabasePage')))
const projectDetailPage = lazy(prefetchable(() => import('@/pages/ProjectDetailPage')))
const projectsPage = lazy(prefetchable(() => import('@/pages/ProjectsPage')))
const registerPage = lazy(prefetchable(() => import('@/pages/RegisterPage')))
const rolesPage = lazy(prefetchable(() => import('@/pages/RolesPage')))
const screenManagerPage = lazy(prefetchable(() => import('@/pages/ScreenManagerPage')))
const settingsPage = lazy(prefetchable(() => import('@/pages/SettingsPage')))
const systemHealthPage = lazy(prefetchable(() => import('@/pages/SystemHealthPage')))
const usersPage = lazy(prefetchable(() => import('@/pages/UsersPage')))
const scadaDemoPage = lazy(prefetchable(() => import('@/pages/ScadaDemoPage')))

/**
 * Navigations run in a transition, so React keeps the old page on screen until the next page's chunk
 * arrives. Download every page chunk once the browser is idle so clicks don't wait on the network.
 */
function prefetchPages() {
  const run = () => pageImporters.forEach((load) => void load().catch(() => undefined))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}

function lazyRoute<TProps extends object>(Page: LazyExoticComponent<ComponentType<TProps>>, props: TProps) {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Page {...props} />
    </Suspense>
  )
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      { path: ROUTES.home, element: <Navigate to={ROUTES.projects} replace /> },
      { path: ROUTES.login, element: lazyRoute(loginPage, {}) },
      { path: ROUTES.register, element: lazyRoute(registerPage, {}) },
      {
        element: <ProtectedRoute />,
        children: [
          { path: ROUTES.dashboard, element: <Navigate to={ROUTES.projects} replace /> },
          { path: ROUTES.projects, element: lazyRoute(projectsPage, {}) },
          {
            element: <PermissionRoute permissions={[PERMISSIONS.projectsCreate]} />,
            children: [{ path: ROUTES.newProject, element: lazyRoute(newProjectPage, {}) }],
          },
          {
            element: <PermissionRoute permissions={[PERMISSIONS.designerAccess]} />,
            children: [
              { path: ROUTE_PATTERNS.project, element: lazyRoute(projectDetailPage, {}) },
              { path: ROUTE_PATTERNS.projectDashboard, element: lazyRoute(liveDashboardPage, {}) },
              { path: ROUTE_PATTERNS.projectDatabase, element: lazyRoute(projectDatabasePage, {}) },
              { path: ROUTE_PATTERNS.projectScreens, element: lazyRoute(screenManagerPage, {}) },
              { path: ROUTE_PATTERNS.designer, element: lazyRoute(designerPage, {}) },
              { path: ROUTE_PATTERNS.preview, element: lazyRoute(previewPage, {}) },
            ],
          },
          { path: ROUTE_PATTERNS.projectDataSources, element: <Navigate to={ROUTES.projects} replace /> },
          {
            element: <PermissionRoute permissions={[PERMISSIONS.usersManage]} />,
            children: [{ path: ROUTES.users, element: lazyRoute(usersPage, {}) }],
          },
          {
            element: <PermissionRoute permissions={[PERMISSIONS.rolesManage]} />,
            children: [{ path: ROUTES.roles, element: lazyRoute(rolesPage, {}) }],
          },
          // Connections now belong to a project (designer Communication tab).
          { path: ROUTES.connections, element: <Navigate to={ROUTES.projects} replace /> },
          { path: ROUTES.apiDocs, element: lazyRoute(placeholderPage, { pageKey: 'api-docs' }) },
          { path: ROUTES.systemHealth, element: lazyRoute(systemHealthPage, {}) },
          {
            element: <PermissionRoute permissions={[PERMISSIONS.usersManage]} />,
            children: [{ path: ROUTES.auditLogs, element: lazyRoute(auditLogsPage, {}) }],
          },
          { path: ROUTES.settings, element: lazyRoute(settingsPage, {}) },
          { path: ROUTES.helpCenter, element: lazyRoute(helpCenterPage, {}) },
          { path: ROUTES.feedback, element: lazyRoute(feedbackPage, {}) },
          { path: ROUTES.terms, element: lazyRoute(legalDocumentPage, { documentKey: 'terms' }) },
          { path: ROUTES.privacy, element: lazyRoute(legalDocumentPage, { documentKey: 'privacy' }) },
          { path: ROUTES.deviceInfo, element: lazyRoute(deviceInfoPage, {}) },
          { path: ROUTES.accessTokens, element: lazyRoute(accessTokensPage, {}) },
          { path: ROUTES.profile, element: lazyRoute(profilePage, {}) },
          { path: ROUTES.scadaDemo, element: lazyRoute(scadaDemoPage, {}) },
        ],
      },
      // The runtime page decides access itself from the project's runtime rules
      // (the project's runtime accounts, or public); designer accounts never open it.
      { path: ROUTE_PATTERNS.runtime, element: lazyRoute(runtimePage, {}) },
      { path: ROUTE_PATTERNS.runtimeScreen, element: lazyRoute(runtimePage, {}) },
      { path: '*', element: lazyRoute(notFoundPage, {}) },
    ],
  },
])

prefetchPages()
