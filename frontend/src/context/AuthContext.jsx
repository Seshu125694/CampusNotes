import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api';
import { verifyPlatformPasskey } from '../utils/biometricPass';

const AuthContext = createContext(null);
const UNLOCK_SESSION_KEY = 'campusnotes_unlocked';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [securityPass, setSecurityPass] = useState({ enabled: false, biometricEnabled: false, platformLabel: '' });
  const [subscription, setSubscription] = useState({ planCode: 'free', planName: 'Free Starter', billingCycle: 'monthly', status: 'active', priceInr: 0 });
  const [isAppLocked, setIsAppLocked] = useState(false);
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

  const refreshSecurityPass = useCallback(async () => {
    if (!getStoredToken()) {
      setSecurityPass({ enabled: false, biometricEnabled: false, platformLabel: '' });
      setIsAppLocked(false);
      return;
    }
    try {
      const sp = await api.get('/auth/security-pass');
      setSecurityPass(sp);
      if (sp.enabled && sessionStorage.getItem(UNLOCK_SESSION_KEY) !== '1') {
        setIsAppLocked(true);
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshSubscription = useCallback(async () => {
    if (!getStoredToken()) {
      setSubscription({ planCode: 'free', planName: 'Free Starter', billingCycle: 'monthly', status: 'active', priceInr: 0 });
      return;
    }
    try {
      const subRes = await api.get('/auth/subscription');
      if (subRes?.subscription) setSubscription(subRes.subscription);
    } catch {
      // Keep default free state
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setStats(null);
      setNotifications([]);
      setSecurityPass({ enabled: false, biometricEnabled: false, platformLabel: '' });
      setIsAppLocked(false);
      setLoading(false);
      return;
    }

    try {
      const data = await api.get('/auth/profile');
      setUser(data.user);
      setStats(data.stats || null);
      if (data.user?.role === 'student') {
        try {
          const notifRes = await api.get('/auth/notifications');
          setNotifications(notifRes.notifications || []);
        } catch {
          setNotifications([]);
        }
      } else {
        setNotifications([]);
      }
      await refreshSecurityPass();
      await refreshSubscription();
    } catch {
      setStoredToken('');
      setUser(null);
      setStats(null);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [refreshSecurityPass, refreshSubscription]);

  useEffect(() => {
    loadTaxonomy();
    refreshProfile();
  }, [loadTaxonomy, refreshProfile]);

  const login = async (credentials) => {
    const data = await api.post('/auth/login', credentials);
    setStoredToken(data.token);
    sessionStorage.setItem(UNLOCK_SESSION_KEY, '1');
    setUser(data.user);
    try {
      await refreshProfile();
    } catch {
      // Keep authenticated session even if secondary profile refresh is slow
    }
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setStoredToken(data.token);
    sessionStorage.setItem(UNLOCK_SESSION_KEY, '1');
    setUser(data.user);
    try {
      await refreshProfile();
    } catch {
      // Keep authenticated session even if secondary profile refresh is slow
    }
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Ignore network errors on logout
    }
    sessionStorage.removeItem(UNLOCK_SESSION_KEY);
    setStoredToken('');
    setUser(null);
    setStats(null);
    setNotifications([]);
    setIsAppLocked(false);
  };

  const lockApp = () => {
    if (securityPass.enabled) {
      sessionStorage.removeItem(UNLOCK_SESSION_KEY);
      setIsAppLocked(true);
    }
  };

  const unlockWithPin = async (pin) => {
    await api.post('/auth/security-pass/verify', { pin });
    sessionStorage.setItem(UNLOCK_SESSION_KEY, '1');
    setIsAppLocked(false);
  };

  const unlockWithBiometric = async () => {
    await verifyPlatformPasskey();
    sessionStorage.setItem(UNLOCK_SESSION_KEY, '1');
    setIsAppLocked(false);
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
        securityPass,
        subscription,
        isAppLocked,
        taxonomy,
        loading,
        isAdmin,
        isStudent,
        login,
        register,
        logout,
        lockApp,
        unlockWithPin,
        unlockWithBiometric,
        refreshSecurityPass,
        refreshSubscription,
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
