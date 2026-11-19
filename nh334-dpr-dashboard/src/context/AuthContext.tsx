import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getApiUrl } from '../config/api';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: 'admin' | 'team_lead';
  status: 'active' | 'inactive';
}

export interface ApiFetchOptions extends RequestInit {
  responseType?: 'json' | 'blob' | 'text';
  noRetry?: boolean;
}

export interface ApiError extends Error {
  status?: number;
  data?: any;
}

export interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isTeamLead: boolean;
  isLoading: boolean;
  isLoginModalOpen: boolean;
  openLoginModal: () => void;
  closeLoginModal: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: <T = any>(endpoint: string, options?: ApiFetchOptions) => Promise<T>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_STORAGE_KEY = 'nh334_auth_token';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);

  const openLoginModal = useCallback(() => setIsLoginModalOpen(true), []);
  const closeLoginModal = useCallback(() => setIsLoginModalOpen(false), []);

  /**
   * Unified, authenticated fetch dispatcher
   * Automatically attaches Bearer tokens, resolves URLs, and handles errors
   */
  const apiFetch = useCallback(
    async <T = any>(endpoint: string, options: ApiFetchOptions = {}): Promise<T> => {
      const url = getApiUrl(endpoint);
      const headers = new Headers(options.headers || {});

      // Automatically attach token if available and not explicitly provided
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      // Automatically set Content-Type to application/json only if body is string/object and NOT FormData
      const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
      if (!isFormData && !headers.has('Content-Type') && options.body && typeof options.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }

      let res: Response | null = null;
      let lastError: any = null;
      const maxRetries = options.noRetry ? 1 : 3;
      const retryDelays = [500, 1000, 1500];

      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          res = await fetch(url, {
            ...options,
            headers,
          });

          // Automatically retry if proxy returns 502/503 during momentary backend restarts
          if ((res.status === 502 || res.status === 503) && attempt < maxRetries - 1) {
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
            continue;
          }

          break;
        } catch (networkErr: any) {
          lastError = networkErr;
          if (attempt < maxRetries - 1) {
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
          } else {
            throw networkErr;
          }
        }
      }

      if (!res) {
        throw lastError || new Error('Network request failed');
      }

      if (!res.ok) {
        let errorData: any = null;
        try {
          errorData = await res.json();
        } catch {
          errorData = null;
        }

        const err = new Error(
          errorData?.error || errorData?.message || `HTTP ${res.status}: ${res.statusText}`
        ) as ApiError;
        err.status = res.status;
        err.data = errorData;

        // Auto-logout if token is expired or invalid (HTTP 401)
        if (res.status === 401 && token) {
          sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          setToken(null);
          setUser(null);
        }

        throw err;
      }

      if (options.responseType === 'blob') {
        return (await res.blob()) as unknown as T;
      }
      if (options.responseType === 'text') {
        return (await res.text()) as unknown as T;
      }

      return (await res.json()) as T;
    },
    [token]
  );

  /**
   * Validates token freshness on load
   */
  useEffect(() => {
    let active = true;

    async function verifyInitialSession() {
      if (!token) {
        if (active) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const res = await fetch(getApiUrl('/api/auth/me'), {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.ok) {
          const json = await res.json();
          if (active && json.data?.user) {
            setUser(json.data.user);
          }
        } else {
          // Token invalid or expired
          if (active) {
            sessionStorage.removeItem(TOKEN_STORAGE_KEY);
            setToken(null);
            setUser(null);
          }
        }
      } catch (err) {
        console.warn('[AuthContext] Session verification failed:', err);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    verifyInitialSession();

    return () => {
      active = false;
    };
  }, [token]);

  /**
   * Authenticates user with email and password
   */
  const login = useCallback(
    async (email: string, password: string): Promise<void> => {
      const url = getApiUrl('/api/auth/login');
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        const err = new Error(json?.error || 'Authentication failed.') as ApiError;
        err.status = res.status;
        err.data = json;
        throw err;
      }

      const receivedToken = json?.data?.token;
      const receivedUser = json?.data?.user;

      if (!receivedToken || !receivedUser) {
        throw new Error('Invalid authentication response from server.');
      }

      sessionStorage.setItem(TOKEN_STORAGE_KEY, receivedToken);
      setToken(receivedToken);
      setUser(receivedUser);
      setIsLoginModalOpen(false);
    },
    []
  );

  /**
   * Logs out user and terminates session
   */
  const logout = useCallback(async (): Promise<void> => {
    try {
      if (token) {
        await fetch(getApiUrl('/api/auth/logout'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
    } finally {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      setToken(null);
      setUser(null);
    }
  }, [token]);

  const value: AuthContextType = {
    user,
    token,
    isAuthenticated: !!user && !!token,
    isAdmin: user?.role === 'admin',
    isTeamLead: user?.role === 'team_lead',
    isLoading,
    isLoginModalOpen,
    openLoginModal,
    closeLoginModal,
    login,
    logout,
    apiFetch,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
