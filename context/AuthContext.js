import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerPushTokenWithJwt } from '../hooks/usePushNotifications';
import { API_ORIGIN } from '../utils/config';

export const AuthContext = createContext({
  user: null,
  token: null,
  login: async (userData, token) => {},
  logout: async () => {},
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAuth = async () => {
      try {
        const authData = await AsyncStorage.getItem('lawyer_auth');
        if (authData) {
          const parsed = JSON.parse(authData);
          setUser(parsed.lawyer);
          setToken(parsed.token);

          // ── Re-register push token for persisted session ──
          // User is already logged in — register the token now using their stored JWT
          if (parsed.token) {
            registerPushTokenWithJwt(
              `${API_ORIGIN}/lawyers/push-token`,
              parsed.token
            ).catch((e) => console.log('[Push] Startup registration failed:', e.message));
          }
        }
      } catch (e) {
        console.error('Auth load error', e);
      } finally {
        setLoading(false);
      }
    };
    loadAuth();
  }, []);

  const login = async (userData, jwtToken) => {
    setUser(userData);
    setToken(jwtToken);
    await AsyncStorage.setItem(
      'lawyer_auth',
      JSON.stringify({ lawyer: userData, token: jwtToken })
    );
  };

  const logout = async () => {
    setUser(null);
    setToken(null);
    await AsyncStorage.removeItem('lawyer_auth');
    await AsyncStorage.removeItem('expoPushToken');
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
