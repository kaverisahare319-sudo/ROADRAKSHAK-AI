import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStoredToken, setStoredToken } from '../api/client.js';
import { fetchMe, login as apiLogin, register as apiRegister } from '../api/endpoints.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));
  const [sessionNotice, setSessionNotice] = useState('');

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    fetchMe()
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setStoredToken(null);
      setUser(null);
      setSessionNotice('Your session expired. Please sign in again.');
    };
    window.addEventListener('rr:unauthorized', onExpired);
    return () => window.removeEventListener('rr:unauthorized', onExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await apiLogin(email, password);
    setStoredToken(res.token);
    setUser(res.user);
    setSessionNotice('');
    return res.user;
  }, []);

  const register = useCallback(async (name, email, password, role = 'citizen') => {
    const res = await apiRegister(name, email, password, role);
    setStoredToken(res.token);
    setUser(res.user);
    setSessionNotice('');
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, sessionNotice, clearSessionNotice: () => setSessionNotice(''), login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
