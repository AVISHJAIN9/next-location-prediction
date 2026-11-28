import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('nlp_access_token'));
  const [consent, setConsent] = useState(null);
  const [demoUsers, setDemoUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch demo personas
  const loadDemoUsers = useCallback(async () => {
    try {
      const demos = await api.getDemoUsers();
      setDemoUsers(demos);
    } catch (err) {
      console.warn('Could not load demo users from backend:', err.message);
    }
  }, []);

  // Validate session and refresh current profile
  const refreshProfile = useCallback(async () => {
    const currentToken = localStorage.getItem('nlp_access_token');
    if (!currentToken) {
      setUser(null);
      setConsent(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const profile = await api.getMe();
      setUser(profile);
      setConsent(profile.consent || null);
    } catch (err) {
      console.error('Session validation error:', err.message);
      // Auto-logout on 401
      if (err.status === 401) {
        logout();
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialize
  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      logout();
    });

    loadDemoUsers();
    refreshProfile();
  }, [loadDemoUsers, refreshProfile]);

  const login = async (email, password) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.login({ email, password });
      api.setToken(res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      setConsent(res.user?.consent || null);
      await loadDemoUsers();
      return res;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const register = async (name, email, password) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.register({ name, email, password });
      api.setToken(res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      setConsent(res.user?.consent || null);
      await loadDemoUsers();
      return res;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const switchDemoUser = async (demoUserId) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.demoSwitch(demoUserId);
      api.setToken(res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      setConsent(res.user?.consent || null);
      await loadDemoUsers();
      return res;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateConsent = async (consentPayload) => {
    try {
      const updated = await api.updateConsent(consentPayload);
      setConsent(updated);
      if (user) {
        setUser({ ...user, consent: updated });
      }
      await loadDemoUsers();
      return updated;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const logout = () => {
    api.setToken(null);
    setToken(null);
    setUser(null);
    setConsent(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        consent,
        demoUsers,
        loading,
        error,
        isAuthenticated: !!user && !!token,
        login,
        register,
        logout,
        switchDemoUser,
        refreshProfile,
        updateConsent,
        loadDemoUsers,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
