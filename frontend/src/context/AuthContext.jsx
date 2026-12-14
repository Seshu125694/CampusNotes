import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [taxonomy, setTaxonomy] = useState({
    departments: [],
    semesters: [],
    subjects: [],
    categories: [],
    storage: { provider: 'local', bucket: 'local-disk' },
  });
  const [loading, setLoading] = useState(true);

  const loadTaxonomy = useCallback(async () => {
    try {
      const data = await api.get('/notes/taxonomy');
      setTaxonomy(data);
    } catch {
      // Handled gracefully
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setStats(null);
      setNotifications([]);
      setLoading(false);
      return;
    }

    try {
      const data = await api.get('/auth/profile');
      setUser(data.user);
      setStats(data.stats || null);
      if (data.user?.role === 'student') {
        const notifRes = await api.get('/auth/notifications');
        setNotifications(notifRes.notifications || []);
      } else {
        setNotifications([]);
      }
    } catch {
      setStoredToken('');
      setUser(null);
      setStats(null);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTaxonomy();
    refreshProfile();
  }, [loadTaxonomy, refreshProfile]);

  const login = async (credentials) => {
    const data = await api.post('/auth/login', credentials);
    setStoredToken(data.token);
    setUser(data.user);
    await refreshProfile();
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setStoredToken(data.token);
    setUser(data.user);
    await refreshProfile();
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken('');
    setUser(null);
    setStats(null);
    setNotifications([]);
  };

  const markAllNotificationsRead = async () => {
    try {
      await api.patch('/auth/notifications/read', {});
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // Ignore
    }
  };

  const isAdmin = Boolean(user && user.role !== 'student');
  const isStudent = Boolean(user && user.role === 'student');

  return (
    <AuthContext.Provider
      value={{
        user,
        stats,
        notifications,
        taxonomy,
        loading,
        isAdmin,
        isStudent,
        login,
        register,
        logout,
        refreshProfile,
        loadTaxonomy,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
