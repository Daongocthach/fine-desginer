import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <div className="auth-loading">Initializing SCADA security context...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }}/>;
  }

  return children;
}
