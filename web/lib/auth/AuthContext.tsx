"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import { useRouter } from 'next/navigation';

export interface User {
  id: string;
  username: string;
  role: string;
  permissions?: string[];
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (user: User) => void;
  logout: () => Promise<void>;
  refreshToken: () => Promise<boolean>;
  hasPermission: (permission: string | string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchUser = useCallback(async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data);
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'response' in error) {
        const status = (error as { response?: { status?: number } }).response?.status;
        if (status === 401) {
          try {
            const refreshRes = await api.post('/auth/refresh');
            setUser(refreshRes.data.user);
            return;
          } catch {
            setUser(null);
            if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
              router.push('/login');
            }
          }
        } else {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [router]); // Run on initial mount only

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = (newUser: User) => {
    setUser(newUser);
    router.push('/dashboard');
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    } finally {
      setUser(null);
      router.push('/login');
    }
  };

  const refreshToken = async (): Promise<boolean> => {
    try {
      const response = await api.post('/auth/refresh');
      setUser(response.data.user);
      return true;
    } catch {
      setUser(null);
      return false;
    }
  };

  const hasPermission = useCallback(
    (perm: string | string[]): boolean => {
      if (!user) return false;
      if (user.role === 'MILL_MASTER') return true;
      if (!user.permissions) return false;
      if (Array.isArray(perm)) {
        return perm.some((p) => user.permissions?.includes(p));
      }
      return user.permissions.includes(perm);
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshToken, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
