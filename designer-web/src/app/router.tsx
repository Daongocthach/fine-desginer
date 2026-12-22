import { prepareAgentRenderRoute } from '@/pages/agent-render.utils'
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { RouteFallback } from '@/common/components/feedback'
import { ROUTE_PATTERNS, ROUTES } from '@/constants/routes'
import { PermissionRoute } from '@/features/auth/components/PermissionRoute'
import { GuestRoute } from '@/features/auth/components/GuestRoute'
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute'
import { PERMISSIONS } from '@/features/auth/constants'
import RouteErrorPage from '@/pages/RouteErrorPage'

prepareAgentRenderRoute()
const agentRenderPage = lazy(() => import('@/pages/AgentRenderPage'))

const designerPage = lazy(() => import('@/pages/DesignerPage'))
const deviceInfoPage = lazy(() => import('@/pages/DeviceInfoPage'))
const accessTokensPage = lazy(() => import('@/pages/AccessTokensPage'))
const feedbackPage = lazy(() => import('@/pages/FeedbackPage'))
const helpCenterPage = lazy(() => import('@/pages/HelpCenterPage'))
const guideArticlePage = lazy(() => import('@/pages/GuideArticlePage'))
const errorLogsPage = lazy(() => import('@/pages/ErrorLogsPage'))
const legalDocumentPage = lazy(() => import('@/pages/LegalDocumentPage'))
const loginPage = lazy(() => import('@/pages/LoginPage'))
const newProjectPage = lazy(() => import('@/pages/NewProjectPage'))
const notFoundPage = lazy(() => import('@/pages/NotFoundPage'))
const placeholderPage = lazy(() => import('@/pages/PlaceholderPage'))
const auditLogsPage = lazy(() => import('@/pages/AuditLogsPage'))
const previewPage = lazy(() => import('@/pages/PreviewPage'))
const runtimePage = lazy(() => import('@/pages/RuntimePage'))
const profilePage = lazy(() => import('@/pages/ProfilePage'))
const projectDatabasePage = lazy(() => import('@/pages/ProjectDatabasePage'))
const projectDetailPage = lazy(() => import('@/pages/ProjectDetailPage'))
const projectsPage = lazy(() => import('@/pages/ProjectsPage'))
const registerPage = lazy(() => import('@/pages/RegisterPage'))
const rolesPage = lazy(() => import('@/pages/RolesPage'))
const screenManagerPage = lazy(() => import('@/pages/ScreenManagerPage'))
const settingsPage = lazy(() => import('@/pages/SettingsPage'))
const usersPage = lazy(() => import('@/pages/UsersPage'))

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
      { path: '/agent-render', element: lazyRoute(agentRenderPage, {}) },
      { path: ROUTES.home, element: <Navigate to={ROUTES.projects} replace /> },
      {
        element: <GuestRoute />,
        children: [
          { path: ROUTES.login, element: lazyRoute(loginPage, {}) },
          { path: ROUTES.register, element: lazyRoute(registerPage, {}) },
        ],
      },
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
              { path: ROUTE_PATTERNS.projectDashboard, element: lazyRoute(projectDetailPage, {}) },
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
          {
            element: <PermissionRoute permissions={[PERMISSIONS.usersManage]} />,
            children: [{ path: ROUTES.auditLogs, element: lazyRoute(auditLogsPage, {}) }],
          },
          { path: ROUTES.settings, element: lazyRoute(settingsPage, {}) },
          { path: ROUTES.helpCenter, element: lazyRoute(helpCenterPage, {}) },
          { path: ROUTES.guideArticle, element: lazyRoute(guideArticlePage, {}) },
          { path: ROUTES.feedback, element: lazyRoute(feedbackPage, {}) },
          { path: ROUTES.terms, element: lazyRoute(legalDocumentPage, { documentKey: 'terms' }) },
          { path: ROUTES.privacy, element: lazyRoute(legalDocumentPage, { documentKey: 'privacy' }) },
          { path: ROUTES.deviceInfo, element: lazyRoute(deviceInfoPage, {}) },
          { path: ROUTES.accessTokens, element: lazyRoute(accessTokensPage, {}) },
          { path: ROUTES.errorLogs, element: lazyRoute(errorLogsPage, {}) },
          { path: ROUTES.profile, element: lazyRoute(profilePage, {}) },
        ],
      },
      // The published runtime is public: no sign-in, every screen and widget is shown.
      { path: ROUTE_PATTERNS.runtime, element: lazyRoute(runtimePage, {}) },
      { path: ROUTE_PATTERNS.runtimeScreen, element: lazyRoute(runtimePage, {}) },
      { path: '*', element: lazyRoute(notFoundPage, {}) },
    ],
  },
])
