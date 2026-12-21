import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearToken, getToken, saveToken, setUnauthorizedHandler } from '../lib/api';
import type { SystemConfig, User } from '../types';

interface AuthContextValue {
  user: User | null;
  config: SystemConfig | null;
  loading: boolean;
  isPrivileged: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshConfig: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setConfig(null);
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await api.get<SystemConfig>('/api/config');
      setConfig(cfg);
    } catch {
      /* ignorado */
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setConfig(null);
    });

    const init = async () => {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const [{ user: me }, cfg] = await Promise.all([
          api.get<{ user: User }>('/api/auth/me'),
          api.get<SystemConfig>('/api/config'),
        ]);
        setUser(me);
        setConfig(cfg);
      } catch {
        clearToken();
        setUser(null);
        setConfig(null);
      } finally {
        setLoading(false);
      }
    };

    init();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>('/api/auth/login', {
      email,
      password,
    });
    saveToken(res.token);
    setUser(res.user);
    await refreshConfig();
  };

  const isPrivileged = user?.role === 'ADMIN' || user?.role === 'PM';
  const isAdmin = user?.role === 'ADMIN';

  return (
    <AuthContext.Provider
      value={{ user, config, loading, isPrivileged, isAdmin, login, logout, refreshConfig }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
