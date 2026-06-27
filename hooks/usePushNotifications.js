import { useEffect, useRef } from 'react';
import { navigationRef } from '../utils/navigationRef';
import { Platform, AppState, Linking } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── Foreground notification handler ──────────────────────────────────────────
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// ── Register Android notification channels ────────────────────────────────────
export async function setupNotificationChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('messages', {
    name: 'Messages',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#3B82F6',
  });
  await Notifications.setNotificationChannelAsync('appointments', {
    name: 'Appointments',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#10B981',
  });
}

// ── Get Expo push token ───────────────────────────────────────────────────────
export async function getExpoPushToken() {
  if (!Device.isDevice) return null;

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.log('[Push] Permission not granted');
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    console.log('[Push] Token obtained:', token);
    return token;
  } catch (err) {
    console.error('[Push] Failed to get push token:', err.message);
    return null;
  }
}

// ── Send token to server using a provided JWT token directly ──────────────────
export async function registerPushTokenWithJwt(apiEndpoint, jwtToken) {
  try {
    await setupNotificationChannels();
    const token = await getExpoPushToken();
    if (!token) return null;

    await AsyncStorage.setItem('expoPushToken', token);

    const res = await fetch(apiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwtToken}`,
      },
      body: JSON.stringify({ pushToken: token }),
    });

    if (res.ok) {
      console.log('[Push] Lawyer token registered with backend');
    } else {
      console.warn('[Push] Backend rejected lawyer token:', res.status);
    }

    return token;
  } catch (err) {
    console.error('[Push] registerPushTokenWithJwt error:', err.message);
    return null;
  }
}

// ── Send token to server using stored AsyncStorage auth ───────────────────────
export async function registerPushToken(apiEndpoint) {
  try {
    await setupNotificationChannels();
    const token = await getExpoPushToken();
    if (!token) return null;

    await AsyncStorage.setItem('expoPushToken', token);

    // Lawyer app stores auth in 'lawyer_auth'
    const authRaw = await AsyncStorage.getItem('lawyer_auth');
    const jwtToken = authRaw ? JSON.parse(authRaw).token : null;

    if (!jwtToken) {
      console.log('[Push] No lawyer auth token yet — will retry after login');
      return token;
    }

    const res = await fetch(apiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwtToken}`,
      },
      body: JSON.stringify({ pushToken: token }),
    });

    if (res.ok) {
      console.log('[Push] Lawyer token registered with backend');
    } else {
      console.warn('[Push] Backend rejected lawyer token:', res.status);
    }

    return token;
  } catch (err) {
    console.error('[Push] registerPushToken error:', err.message);
    return null;
  }
}

// ── Hook: use in Root (adds listeners + AppState retry) ──────────────────────
export function usePushNotifications(apiEndpoint) {
  const notificationListener = useRef();
  const responseListener = useRef();
  const appStateRef = useRef(AppState.currentState);

  // Try to register once on mount
  useEffect(() => {
    registerPushToken(apiEndpoint);
  }, [apiEndpoint]);

  // Re-register when app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (appStateRef.current.match(/inactive|background/) && nextState === 'active') {
        await registerPushToken(apiEndpoint);
      }
      appStateRef.current = nextState;
    });
    return () => sub?.remove?.();
  }, [apiEndpoint]);

  // Foreground notification listener
  useEffect(() => {
    notificationListener.current = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log('[Push] Notification received in foreground:', notification.request.content.title);
      }
    );

    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data;
        console.log('[Push] Notification tapped:', data);

        // Handle Broadcast Notifications
        if (data.type === 'broadcast') {
          if (navigationRef.isReady()) {
            navigationRef.navigate('Notifications');
          } else {
            console.warn('[Push] Navigation ref not ready');
          }
          return;
        }

        if (data.route) {
          if (navigationRef.isReady()) {
            // Handle nested navigation for Tabs
            const tabRoutes = ['Dashboard', 'Appointments', 'Chats', 'Profile'];
            
            if (tabRoutes.includes(data.route)) {
              // Tabs are nested inside the 'Main' Stack.Screen
              navigationRef.navigate('Main', { 
                screen: data.route,
                params: data.params || {}
              });
            } else {
              // Top-level stack screens (ChatDetail, ConsultationDetail, Notifications)
              navigationRef.navigate(data.route, data.params || {});
            }
          } else {
            console.warn('[Push] Navigation ref not ready');
          }
        }
      }
    );

    return () => {
      notificationListener.current?.remove?.();
      responseListener.current?.remove?.();
    };
  }, []);
}
