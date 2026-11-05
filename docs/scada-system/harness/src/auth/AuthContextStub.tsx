import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { AuthUser, LoginResponse } from '../../src-orig/scada_platform/frontend/src/types/auth';

export interface AuthContextValue {
  user: (AuthUser & { displayName?: string; role?: string }) | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string, rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

export type { AuthUser, LoginResponse };

const defaultUser: AuthUser & { displayName: string; role: string } = {
  id: 1,
  username: 'admin',
  fullName: 'System Administrator',
  displayName: 'System Administrator',
  email: 'admin@finepro.vn',
  role: 'SUPER_ADMIN',
  roles: ['SUPER_ADMIN'],
  permissions: [
    'plant.view',
    'workshop.view',
    'project.view',
    'user.view',
    'config.edit',
    'sandcore.view',
    'sandcore.write',
    'project.write',
    'casting.view',
    'casting.write',
  ],
  plantIds: [1],
  workshopIds: [1, 2],
  projectIds: [1, 2],
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';
  const [signedIn, setSignedIn] = useState(!isLoginPage);

  const login = useCallback(async (_username: string, _password: string, _rememberMe: boolean) => {
    setSignedIn(true);
  }, []);

  const logout = useCallback(async () => {
    setSignedIn(false);
  }, []);

  const hasPermission = useCallback((_permission: string) => true, []);

  const value = useMemo(() => {
    const isLogin = location.pathname === '/login';
    const activeUser = isLogin && !signedIn ? null : defaultUser;
    return {
      user: activeUser,
      token: activeUser ? 'fake-harness-jwt-token' : null,
      isLoading: false,
      login,
      logout,
      hasPermission,
    };
  }, [hasPermission, location.pathname, login, logout, signedIn]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
