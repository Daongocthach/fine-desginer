import { createBrowserRouter, Navigate } from 'react-router-dom'
import ProtectedRoute from '../features/auth/components/ProtectedRoute'
import AdminRoute from '../features/auth/components/AdminRoute'
import DesignerPage from '../pages/DesignerPage'
import LoginPage from '../pages/LoginPage'
import NewProjectPage from '../pages/NewProjectPage'
import NotFoundPage from '../pages/NotFoundPage'
import PlaceholderPage from '../pages/PlaceholderPage'
import PreviewPage from '../pages/PreviewPage'
import ProjectDetailPage from '../pages/ProjectDetailPage'
import ProjectsPage from '../pages/ProjectsPage'
import ScreenManagerPage from '../pages/ScreenManagerPage'
import ProfilePage from '../pages/ProfilePage'
import RegisterPage from '../pages/RegisterPage'
import RolesPage from '../pages/RolesPage'
import SettingsPage from '../pages/SettingsPage'
import UsersPage from '../pages/UsersPage'
import SystemHealthPage from '../pages/SystemHealthPage'
import AuditLogsPage from '../pages/AuditLogsPage'
import ProjectDataSourcesPage from '../pages/ProjectDataSourcesPage'

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/projects" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      { path: '/dashboard', element: <PlaceholderPage pageKey="dashboard" /> },
      { path: '/projects', element: <ProjectsPage /> },
      { path: '/projects/new', element: <NewProjectPage /> },
      { path: '/projects/:projectId', element: <ProjectDetailPage /> },
      { path: '/projects/:projectId/screens', element: <ScreenManagerPage /> },
      { path: '/projects/:projectId/data-sources', element: <ProjectDataSourcesPage /> },
      {
        element: <AdminRoute />,
        children: [
          { path: '/users', element: <UsersPage /> },
          { path: '/roles', element: <RolesPage /> },
        ],
      },
      { path: '/api-docs', element: <Navigate to="/settings" replace /> },
      { path: '/system-health', element: <SystemHealthPage /> },
      { path: '/audit-logs', element: <AuditLogsPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/designer/:screenId', element: <DesignerPage /> },
      { path: '/preview/:screenId', element: <PreviewPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
