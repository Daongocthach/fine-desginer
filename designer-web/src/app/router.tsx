import { createElement, lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import ProtectedRoute from '../features/auth/components/ProtectedRoute'
import AdminRoute from '../features/auth/components/AdminRoute'
import RouteErrorPage from '../pages/RouteErrorPage'

const connectionsPage = lazy(() => import('../pages/ConnectionsPage'))
const designerPage = lazy(() => import('../pages/DesignerPage'))
const loginPage = lazy(() => import('../pages/LoginPage'))
const newProjectPage = lazy(() => import('../pages/NewProjectPage'))
const notFoundPage = lazy(() => import('../pages/NotFoundPage'))
const placeholderPage = lazy(() => import('../pages/PlaceholderPage'))
const previewPage = lazy(() => import('../pages/PreviewPage'))
const runtimePage = lazy(() => import('../pages/RuntimePage'))
const profilePage = lazy(() => import('../pages/ProfilePage'))
const projectDetailPage = lazy(() => import('../pages/ProjectDetailPage'))
const projectsPage = lazy(() => import('../pages/ProjectsPage'))
const registerPage = lazy(() => import('../pages/RegisterPage'))
const rolesPage = lazy(() => import('../pages/RolesPage'))
const screenManagerPage = lazy(() => import('../pages/ScreenManagerPage'))
const settingsPage = lazy(() => import('../pages/SettingsPage'))
const systemHealthPage = lazy(() => import('../pages/SystemHealthPage'))
const usersPage = lazy(() => import('../pages/UsersPage'))

function withRouteFallback(element: ReactNode) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen min-h-dvh place-items-center bg-background text-sm text-muted-foreground">
          Đang tải màn hình…
        </main>
      }
    >
      {element}
    </Suspense>
  )
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/', element: <Navigate to="/projects" replace /> },
      { path: '/login', element: withRouteFallback(createElement(loginPage)) },
      { path: '/register', element: withRouteFallback(createElement(registerPage)) },
      {
        element: <ProtectedRoute />,
        children: [
          { path: '/dashboard', element: <Navigate to="/projects" replace /> },
          { path: '/projects', element: withRouteFallback(createElement(projectsPage)) },
          {
            element: <AdminRoute permissions={['projects.create']} />,
            children: [{ path: '/projects/new', element: withRouteFallback(createElement(newProjectPage)) }],
          },
          {
            element: <AdminRoute permissions={['designer.access']} />,
            children: [
              { path: '/projects/:projectId', element: withRouteFallback(createElement(projectDetailPage)) },
              {
                path: '/projects/:projectId/screens',
                element: withRouteFallback(createElement(screenManagerPage)),
              },
              { path: '/designer/:screenId', element: withRouteFallback(createElement(designerPage)) },
              { path: '/preview/:screenId', element: withRouteFallback(createElement(previewPage)) },
            ],
          },
          { path: '/projects/:projectId/data-sources', element: <Navigate to="/projects" replace /> },
          {
            element: <AdminRoute permissions={['users.manage']} />,
            children: [{ path: '/users', element: withRouteFallback(createElement(usersPage)) }],
          },
          {
            element: <AdminRoute permissions={['roles.manage']} />,
            children: [{ path: '/roles', element: withRouteFallback(createElement(rolesPage)) }],
          },
          {
            element: <AdminRoute permissions={['connections.manage']} />,
            children: [{ path: '/connections', element: withRouteFallback(createElement(connectionsPage)) }],
          },
          { path: '/api-docs', element: withRouteFallback(createElement(placeholderPage, { pageKey: 'api-docs' })) },
          { path: '/system-health', element: withRouteFallback(createElement(systemHealthPage)) },
          {
            path: '/audit-logs',
            element: withRouteFallback(createElement(placeholderPage, { pageKey: 'audit-logs' })),
          },
          { path: '/settings', element: withRouteFallback(createElement(settingsPage)) },
          { path: '/profile', element: withRouteFallback(createElement(profilePage)) },
          { path: '/runtime/:projectId', element: withRouteFallback(createElement(runtimePage)) },
          { path: '/runtime/:projectId/:screenId', element: withRouteFallback(createElement(runtimePage)) },
        ],
      },
      { path: '*', element: withRouteFallback(createElement(notFoundPage)) },
    ],
  },
])
