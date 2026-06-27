import React, { useContext, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  Platform,
  Linking
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

const { width } = Dimensions.get('window');

export default function NotificationsScreen({ navigation }) {
  const { isDark } = useContext(ThemeContext);
  const { token } = useContext(AuthContext);

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const tc = isDark ? '#F8FAFC' : '#0F172A';
  const mt = isDark ? '#94A3B8' : '#64748B';
  const sf = isDark ? '#1E293B' : '#FFFFFF';
  const bd = isDark ? '#334155' : '#E2E8F0';
  const bg = isDark ? '#0F172A' : '#F8FAFC';
  const accent = '#4F46E5'; // Royal Blue for Lawyer app

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setNotifications(data.notifications);
      }
    } catch (err) {
      console.warn('fetchNotifications error', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications();
  };

  const markAllAsRead = async () => {
    try {
      await fetch(`${API_ORIGIN}/lawyers/notifications/mark-read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {}
  };

  const clearAll = async () => {
    try {
      await fetch(`${API_ORIGIN}/lawyers/notifications`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications([]);
    } catch (err) {}
  };

  const handlePress = (item) => {
    if (item.data?.route) {
      const tabRoutes = ['Dashboard', 'Appointments', 'Chats', 'Profile'];
      
      if (tabRoutes.includes(item.data.route)) {
        // Tabs are nested inside 'Main'
        navigation.navigate('Main', { 
          screen: item.data.route,
          params: item.data.params || {}
        });
      } else {
        // Top-level stack screens
        navigation.navigate(item.data.route, item.data.params || {});
      }
    }
  };

  const renderItem = ({ item }) => {
    const isApt = item.data?.type?.includes('appointment');
    const isMsg = item.data?.type === 'new_message';

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => handlePress(item)}
        style={[
          s.card,
          {
            backgroundColor: item.isRead ? sf : (isDark ? '#2D3748' : '#F5F3FF'),
            borderColor: item.isRead ? bd : accent,
            borderLeftWidth: item.isRead ? 1 : 4
          }
        ]}
      >
        <View style={s.iconW}>
          <View style={[s.iconC, { backgroundColor: isDark ? '#2D3748' : '#EEF2FF' }]}>
            <Ionicons 
              name={isApt ? 'calendar' : isMsg ? 'chatbubble' : 'notifications'} 
              size={20} 
              color={accent} 
            />
          </View>
        </View>
        <View style={s.bodyW}>
          <View style={s.row}>
            <Text style={[s.cTitle, { color: tc }]} numberOfLines={1}>{item.title}</Text>
            <Text style={[s.cTime, { color: mt }]}>
              {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
          <Text style={[s.cBody, { color: mt }]} numberOfLines={3}>{item.body}</Text>
          
          {item.data?.url && (
            <View style={s.actionRow}>
              <View style={s.divider} />
              <View style={s.actionInner}>
                <TouchableOpacity 
                   onPress={() => Linking.openURL(item.data.url)}
                   style={s.linkBtn}
                >
                  <Text style={s.linkText}>OPEN LINK</Text>
                </TouchableOpacity>
                <Ionicons name="send" size={16} color={accent} />
              </View>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[s.root, { backgroundColor: bg }]}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={24} color={tc} />
        </TouchableOpacity>
        <Text style={[s.title, { color: tc }]}>Notifications</Text>
        <TouchableOpacity onPress={clearAll} style={s.clearBtn}>
          <Text style={{ color: accent, fontWeight: '700' }}>Clear</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={accent} /></View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item._id}
          renderItem={renderItem}
          contentContainerStyle={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accent} />}
          onEndReached={markAllAsRead}
          onEndReachedThreshold={0.1}
          ListEmptyComponent={
            <View style={s.empty}>
              <View style={[s.eIcon, { backgroundColor: sf }]}>
                <Ionicons name="notifications-off-outline" size={64} color={mt} />
              </View>
              <Text style={[s.eText, { color: tc }]}>No notifications</Text>
              <Text style={[s.eSub, { color: mt }]}>Everything is caught up!</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  clearBtn: { padding: 8 },
  list: { padding: 20, paddingBottom: 40 },
  card: { flexDirection: 'row', borderRadius: 20, padding: 16, marginBottom: 12, borderWidth: 1, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 10 },
  iconW: { marginRight: 15, justifyContent: 'center' },
  iconC: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bodyW: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cTitle: { fontSize: 16, fontWeight: '700', flex: 1, marginRight: 10 },
  cTime: { fontSize: 11, fontWeight: '600' },
  cBody: { fontSize: 14, lineHeight: 20 },
  actionRow: { marginTop: 12 },
  divider: { height: 1, backgroundColor: '#00000010', marginBottom: 12 },
  actionInner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkBtn: { paddingVertical: 4 },
  linkText: { fontSize: 13, fontWeight: '900', color: '#4F46E5', letterSpacing: 0.5 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 100 },
  eIcon: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  eText: { fontSize: 20, fontWeight: '800', marginBottom: 10 },
  eSub: { fontSize: 15, textAlign: 'center' },
});
