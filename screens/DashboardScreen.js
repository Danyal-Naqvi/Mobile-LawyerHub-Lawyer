import React, { useContext, useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

const { width } = Dimensions.get('window');

export default function DashboardScreen({ navigation }) {
  const { isDark } = useContext(ThemeContext);
  const { user, token } = useContext(AuthContext);

  const [appointments, setAppointments] = useState([]);
  const [kycStatus, setKycStatus] = useState(user?.kycStatus || 'pending');
  const [loading, setLoading] = useState(true);

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? '#334155' : '#E2E8F0';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  const fetchData = useCallback(async () => {
    try {
      // Fetch Appointments
      const aptRes = await fetch(`${API_ORIGIN}/appointments/get`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (aptRes.ok) {
        const aptData = await aptRes.json();
        setAppointments(aptData.data.appointments || []);
      }

      // Fetch Profile (to check KYC status changes)
      const profRes = await fetch(`${API_ORIGIN}/lawyers/get`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (profRes.ok) {
        const profData = await profRes.json();
        setKycStatus(profData.data.lawyer.kycStatus || 'not_submitted');
      }
    } catch (e) {
      console.warn("Dashboard fetch error", e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const pending = appointments.filter(a => a.status === 'pending');
  const confirmed = appointments.filter(a => a.status === 'confirmed');
  
  // Get today's appointments
  const today = new Date();
  const todayStarts = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const todayEnds = todayStarts + 24 * 60 * 60 * 1000;
  
  const todayAppts = confirmed.filter(a => {
    if (!a.startTimeUtc) return false;
    const t = new Date(a.startTimeUtc).getTime();
    return t >= todayStarts && t < todayEnds;
  });

  const handleAction = (type) => {
    if (type === 'kyc') return navigation.navigate('Profile', { screen: 'KYC' });
    if (type === 'availability') return navigation.navigate('Profile', { screen: 'Availability' });
    if (type === 'appointments') return navigation.navigate('Appointments');
  };

  const renderKycWarning = () => {
    if (kycStatus === 'approved') return null;
    
    const isRejected = kycStatus === 'rejected';
    const isPending = kycStatus === 'pending' || kycStatus === 'not_submitted';
    
    const bgColor = isRejected ? '#FEF2F2' : kycStatus === 'pending' ? '#EFF6FF' : '#FFFBEB';
    const borderColor = isRejected ? '#FECACA' : kycStatus === 'pending' ? '#DBEAFE' : '#FDE68A';
    const accentColor = isRejected ? '#DC2626' : kycStatus === 'pending' ? '#3B82F6' : '#D97706';
    const titleColor = isRejected ? '#B91C1C' : kycStatus === 'pending' ? '#1E40AF' : '#92400E';
    const icon = isRejected ? 'close-circle' : kycStatus === 'pending' ? 'time' : 'warning';

    return (
      <TouchableOpacity 
        style={[styles.kycCard, { backgroundColor: bgColor, borderColor: borderColor }]}
        onPress={() => handleAction('kyc')}
        activeOpacity={0.8}
      >
        <Ionicons name={icon} size={24} color={accentColor} />
        <View style={styles.kycTextWrap}>
          <Text style={[styles.kycTitle, { color: titleColor }]}>
            {isRejected ? 'KYC Rejected' : kycStatus === 'pending' ? 'Verification in Progress' : 'Identity Verification'}
          </Text>
          <Text style={[styles.kycDesc, { color: titleColor, opacity: 0.8 }]}>
            {isRejected 
              ? 'Your documents were rejected. Tap to resubmit.' 
              : kycStatus === 'pending'
                ? 'Your credentials are being reviewed by our team.'
                : 'Please upload your ID and license to get verified.'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={accentColor} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        
        <View style={styles.header}>
          <View>
            <Text style={[styles.greeting, { color: muted }]}>Welcome back,</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
               <Text style={[styles.name, { color: textColor }]}>Attorney {user?.name?.split(' ')[0]}</Text>
               {kycStatus === 'approved' && <Ionicons name="checkmark-circle" size={20} color="#10B981" style={{ marginLeft: 6, marginTop: 4 }} />}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TouchableOpacity 
              style={[styles.headerIconBtn, { borderColor: border }]}
              onPress={() => navigation.navigate('Notifications')}
            >
              <Ionicons name="notifications-outline" size={22} color={muted} />
              <View style={styles.unreadDot} />
            </TouchableOpacity>
          </View>
        </View>

        {renderKycWarning()}

        <Text style={[styles.sectionTitle, { color: textColor }]}>Overview</Text>
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: surface, borderColor: border }]}>
            <View style={[styles.statIconWrap, { backgroundColor: '#EEF2FF' }]}>
              <Ionicons name="calendar-outline" size={22} color="#4F46E5" />
            </View>
            <Text style={[styles.statValue, { color: textColor }]}>{todayAppts.length}</Text>
            <Text style={[styles.statLabel, { color: muted }]}>Today's Clients</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: surface, borderColor: border }]}>
             <View style={[styles.statIconWrap, { backgroundColor: '#FFF7ED' }]}>
              <Ionicons name="time-outline" size={22} color="#EA580C" />
            </View>
            <Text style={[styles.statValue, { color: textColor }]}>{pending.length}</Text>
            <Text style={[styles.statLabel, { color: muted }]}>Pending Requests</Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: textColor, marginTop: 24 }]}>Quick Actions</Text>
        <View style={styles.quickActions}>
          <TouchableOpacity 
            style={[styles.actionCard, { backgroundColor: surface, borderColor: border }]} 
            onPress={() => handleAction('availability')}
          >
            <LinearGradient colors={['#10B981', '#059669']} style={styles.actionIcon}>
              <Ionicons name="time" size={24} color="#FFF" />
            </LinearGradient>
            <Text style={[styles.actionTitle, { color: textColor }]}>Set Schedule</Text>
            <Text style={[styles.actionDesc, { color: muted }]}>Manage slots</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.actionCard, { backgroundColor: surface, borderColor: border }]}
            onPress={() => handleAction('appointments')}
          >
            <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.actionIcon}>
              <Ionicons name="people" size={24} color="#FFF" />
            </LinearGradient>
            <Text style={[styles.actionTitle, { color: textColor }]}>Requests</Text>
            <Text style={[styles.actionDesc, { color: muted }]}>{pending.length} new</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.recentSection}>
          <Text style={[styles.sectionTitle, { color: textColor }]}>Today's Appointments</Text>
          {loading ? (
             <ActivityIndicator size="small" color="#4F46E5" style={{ marginTop: 20 }} />
          ) : todayAppts.length === 0 ? (
            <View style={[styles.emptyState, { backgroundColor: surface, borderColor: border }]}>
              <Ionicons name="cafe-outline" size={40} color={muted} style={{ marginBottom: 12 }} />
              <Text style={{ color: textColor, fontSize: 16, fontWeight: '600' }}>No appointments today</Text>
              <Text style={{ color: muted, marginTop: 4 }}>You have a free schedule.</Text>
            </View>
          ) : (
             todayAppts.map(apt => (
               <View key={apt._id} style={[styles.apptCard, { backgroundColor: surface, borderColor: border }]}>
                 <View style={styles.apptTimeWrap}>
                    <Text style={[styles.apptTime, { color: '#4F46E5' }]}>
                      {new Date(apt.startTimeUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                 </View>
                 <View style={styles.apptInfo}>
                    <Text style={[styles.appClientName, { color: textColor }]}>{apt.clientName}</Text>
                    <Text style={[styles.appClientType, { color: muted }]}>Consultation</Text>
                 </View>
               </View>
             ))
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 24, paddingBottom: 100 },
  
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  greeting: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  name: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  headerIconBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  unreadDot: { position: 'absolute', top: 10, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444', borderWidth: 1.5, borderColor: '#FFF' },
  avatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  kycCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 24 },
  kycTextWrap: { flex: 1, marginHorizontal: 12 },
  kycTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  kycDesc: { fontSize: 13, lineHeight: 18 },

  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, letterSpacing: -0.3 },
  
  statsRow: { flexDirection: 'row', gap: 16 },
  statCard: { flex: 1, padding: 16, borderRadius: 20, borderWidth: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 8, elevation: 2 },
  statIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  statValue: { fontSize: 28, fontWeight: '800', marginBottom: 2 },
  statLabel: { fontSize: 13, fontWeight: '500' },

  quickActions: { flexDirection: 'row', gap: 16 },
  actionCard: { flex: 1, padding: 16, borderRadius: 20, borderWidth: 1, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 8, elevation: 2 },
  actionIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  actionTitle: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  actionDesc: { fontSize: 12 },

  recentSection: { marginTop: 32 },
  emptyState: { padding: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderStyle: 'dashed' },
  
  apptCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 12 },
  apptTimeWrap: { borderRightWidth: 1, borderRightColor: '#E2E8F0', paddingRight: 16, marginRight: 16 },
  apptTime: { fontSize: 15, fontWeight: '800' },
  apptInfo: { flex: 1 },
  appClientName: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  appClientType: { fontSize: 13 }
});
