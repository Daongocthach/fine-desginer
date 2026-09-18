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
import ProfilePage from '../pages/ProfilePage'
import RegisterPage from '../pages/RegisterPage'
import RolesPage from '../pages/RolesPage'
import UsersPage from '../pages/UsersPage'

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
      {
        element: <AdminRoute />,
        children: [
          { path: '/users', element: <UsersPage /> },
          { path: '/roles', element: <RolesPage /> },
        ],
      },
      { path: '/api-docs', element: <PlaceholderPage pageKey="api-docs" /> },
      { path: '/system-health', element: <PlaceholderPage pageKey="system-health" /> },
      { path: '/audit-logs', element: <PlaceholderPage pageKey="audit-logs" /> },
      { path: '/settings', element: <PlaceholderPage pageKey="settings" /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/designer/:screenId', element: <DesignerPage /> },
      { path: '/preview/:screenId', element: <PreviewPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
