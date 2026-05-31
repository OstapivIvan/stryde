import { useState, useEffect, createContext, useContext } from 'react';
import { authApi, restoreToken, removeToken, setUnauthorizedHandler } from '../services/api';

interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  userId: string | null;
  displayName: string | null;
  login:    (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout:   () => Promise<void>;
}

export const AuthContext = createContext<AuthState>({} as AuthState);

export function useAuthState(): AuthState {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading]             = useState(true);
  const [userId, setUserId]                   = useState<string | null>(null);
  const [displayName, setDisplayName]         = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setIsAuthenticated(false);
      setUserId(null);
      setDisplayName(null);
    });
    restoreToken().then(async (token) => {
      if (token) {
        try {
          const me = await authApi.me();
          setIsAuthenticated(true);
          setUserId(me.userId);
          setDisplayName(me.displayName);
        } catch (e: any) {
          const status = e?.response?.status;
          if (status === 401) {
            // Token is genuinely invalid — log out
            await removeToken();
          } else {
            // Network error / tunnel down — keep token, assume still valid
            setIsAuthenticated(true);
          }
        }
      }
      setIsLoading(false);
    });
  }, []);

  const login = async (email: string, password: string) => {
    await authApi.login(email, password);
    const me = await authApi.me();
    setIsAuthenticated(true);
    setUserId(me.userId);
    setDisplayName(me.displayName);
  };

  const register = async (email: string, password: string, displayName: string) => {
    await authApi.register(email, password);
    await authApi.login(email, password);
    if (displayName.trim()) {
      try { await authApi.setupProfile(displayName.trim()); } catch { /* non-critical */ }
    }
    const me = await authApi.me();
    setIsAuthenticated(true);
    setUserId(me.userId);
    setDisplayName(me.displayName);
  };

  const logout = async () => {
    await authApi.logout();
    setIsAuthenticated(false);
    setUserId(null);
    setDisplayName(null);
  };

  return { isAuthenticated, isLoading, userId, displayName, login, register, logout };
}

export const useAuth = () => useContext(AuthContext);
