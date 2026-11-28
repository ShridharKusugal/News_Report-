import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../services/api";
import { AuthTokenResponse, User } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (emailOrUsername: string, password: string) => Promise<User>;
  register: (payload: {
    email: string;
    username: string;
    full_name: string;
    password: string;
    apply_as_presenter?: boolean;
    presenter_primary_role?: string;
    presenter_bio?: string;
  }) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("fnn_access_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<User>("/api/auth/me");
      setUser(res.data);
    } catch {
      localStorage.removeItem("fnn_access_token");
      localStorage.removeItem("fnn_refresh_token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (emailOrUsername: string, password: string) => {
    const res = await api.post<AuthTokenResponse>("/api/auth/login", {
      email_or_username: emailOrUsername,
      password,
    });
    localStorage.setItem("fnn_access_token", res.data.access_token);
    localStorage.setItem("fnn_refresh_token", res.data.refresh_token);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload: {
    email: string;
    username: string;
    full_name: string;
    password: string;
    apply_as_presenter?: boolean;
    presenter_primary_role?: string;
    presenter_bio?: string;
  }) => {
    const res = await api.post<AuthTokenResponse>("/api/auth/register", payload);
    localStorage.setItem("fnn_access_token", res.data.access_token);
    localStorage.setItem("fnn_refresh_token", res.data.refresh_token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem("fnn_access_token");
    localStorage.removeItem("fnn_refresh_token");
    setUser(null);
  };

  const hasRole = (...roles: string[]) => {
    if (!user) return false;
    if (user.roles.includes("admin")) return true;
    return roles.some((r) => user.roles.includes(r));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
