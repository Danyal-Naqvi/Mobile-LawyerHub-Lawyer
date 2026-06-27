import React, { useContext, useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Switch, Alert, ActivityIndicator, Dimensions, Modal, FlatList, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';
import { LAW_EXPERTISES } from '../utils/constants';

const { width, height } = Dimensions.get('window');

// --- Quick Expertise Modal ---
const ExpertiseModal = ({ visible, onClose, selected, onSave, isDark }) => {
  const [currentSelected, setCurrentSelected] = useState(selected || []);
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const accent = '#3B82F6';

  const toggleExpertise = (item) => {
    if (currentSelected.includes(item)) {
      setCurrentSelected(s => s.filter(i => i !== item));
    } else {
      setCurrentSelected(s => [...s, item]);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: surface }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Update Expertise</Text>
            <TouchableOpacity onPress={onClose}><Ionicons name="close" size={24} color={muted} /></TouchableOpacity>
          </View>
          
          <FlatList 
            data={LAW_EXPERTISES}
            keyExtractor={it => it}
            contentContainerStyle={{ paddingBottom: 20 }}
            renderItem={({ item }) => (
              <TouchableOpacity 
                style={[styles.expertItem, { borderBottomColor: border, backgroundColor: currentSelected.includes(item) ? accent + '10' : 'transparent' }]} 
                onPress={() => toggleExpertise(item)}
              >
                <Text style={[styles.expertItemText, { color: currentSelected.includes(item) ? accent : textColor }]}>{item}</Text>
                {currentSelected.includes(item) && <Ionicons name="checkmark-circle" size={20} color={accent} />}
              </TouchableOpacity>
            )}
          />

          <TouchableOpacity style={styles.saveModalBtn} onPress={() => onSave(currentSelected)}>
            <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={styles.modalBtnGradient}>
              <Text style={styles.modalBtnText}>Save Specializations</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

// --- Premium Action Modal (Logout & Delete) ---
const ActionModal = ({ visible, onClose, onConfirm, mode, isDark }) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const isDelete = mode === 'delete';
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const accent = isDelete ? '#EF4444' : '#3B82F6';

  useEffect(() => {
    if (visible) { setPassword(''); setLoading(false); }
  }, [visible]);

  const handleAction = async () => {
    if (isDelete && !password) {
      Alert.alert("Required", "Please enter your password to confirm.");
      return;
    }
    setLoading(true);
    await onConfirm(isDelete ? password : null);
    setLoading(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={[styles.modalBackdrop, { justifyContent: 'center', alignItems: 'center' }]}>
        <Animatable.View animation="zoomIn" duration={400} style={[styles.actionCard, { backgroundColor: surface }]}>
          <View style={[styles.actionIconStage, { backgroundColor: accent + '10' }]}>
            <Ionicons name={isDelete ? "trash" : "log-out"} size={36} color={accent} />
          </View>
          
          <Text style={[styles.actionTitle, { color: textColor }]}>
            {isDelete ? "Delete Account" : "Sign Out"}
          </Text>
          
          <Text style={[styles.actionSub, { color: muted }]}>
            {isDelete 
              ? "This is permanent. All your professional data and case history will be purged forever."
              : "Are you sure you want to end your professional session? You will need to sign in again to access your portal."}
          </Text>

          {isDelete && (
            <View style={styles.actionInputWrap}>
              <Text style={[styles.actionLabel, { color: muted }]}>Confirm with Password</Text>
              <View style={[styles.modalInputWrapper, { backgroundColor: isDark ? 'rgba(0,0,0,0.2)' : '#F8FAFC', borderColor: border }]}>
                <TextInput
                  style={[styles.modalInput, { color: textColor }]}
                  placeholder="Your secret password"
                  placeholderTextColor={muted}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 8 }}>
                  <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color={muted} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity 
            style={[styles.primaryActionBtn, { backgroundColor: accent }]} 
            onPress={handleAction} 
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#FFF" /> : (
              <Text style={styles.primaryActionText}>{isDelete ? "Delete Forever" : "Sign Out"}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={onClose} style={styles.actionCancel} disabled={loading}>
            <Text style={[styles.actionCancelText, { color: muted }]}>Cancel</Text>
          </TouchableOpacity>
        </Animatable.View>
      </View>
    </Modal>
  );
};

// --- Premium Success Modal ---
const SuccessModal = ({ visible, onClose, message, isDark }) => {
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const accent = '#10B981';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={[styles.modalBackdrop, { justifyContent: 'center', alignItems: 'center' }]}>
        <Animatable.View animation="bounceIn" duration={600} style={[styles.actionCard, { backgroundColor: surface }]}>
          <View style={[styles.actionIconStage, { backgroundColor: accent + '15' }]}>
            <Ionicons name="shield-checkmark" size={40} color={accent} />
          </View>
          <Text style={[styles.actionTitle, { color: textColor, fontSize: 20 }]}>Success</Text>
          <Text style={[styles.actionSub, { color: muted }]}>{message}</Text>
          <TouchableOpacity style={[styles.primaryActionBtn, { backgroundColor: '#3B82F6' }]} onPress={onClose}>
            <Text style={styles.primaryActionText}>Okay, Goodbye</Text>
          </TouchableOpacity>
        </Animatable.View>
      </View>
    </Modal>
  );
};

export default function ProfileScreen({ navigation }) {
  const { isDark, toggleTheme } = useContext(ThemeContext);
  const { user, token, logout } = useContext(AuthContext);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isExpertiseModalVisible, setIsExpertiseModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState(null); // 'logout' or 'delete'
  const [isSuccessModalVisible, setIsSuccessModalVisible] = useState(false);
  const [reviews, setReviews] = useState([]);

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const accent = '#3B82F6';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/get`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        const lawyer = data.data.lawyer;
        setProfile(lawyer);
        
        try {
           const revRes = await fetch(`${API_ORIGIN}/api/reviews/lawyer/${lawyer._id}`);
           const revData = await revRes.json();
           if (revData.success) {
             setReviews(revData.data.reviews || []);
           }
        } catch (revError) {
           console.warn("Reviews fetch error", revError);
        }
      }
    } catch (e) {
      console.warn("Profile fetch error", e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [fetchProfile])
  );

  const handleUpdateExpertise = async (newExpertises) => {
    setIsExpertiseModalVisible(false);
    setLoading(true);
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/update`, {
        method: "PUT",
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ practiceAreas: newExpertises })
      });
      if (res.ok) {
        fetchProfile();
      } else {
        Alert.alert("Error", "Could not update expertise.");
      }
    } catch (e) {
      Alert.alert("Error", "Network error.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setModalMode('logout');
  };

  const handleDeleteAccount = async (password) => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/delete`, {
        method: "POST",
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (res.ok) {
        setModalMode(null);
        setTimeout(() => setIsSuccessModalVisible(true), 400);
      } else {
        Alert.alert("Error", data.message || "Could not delete account. Check your password.");
      }
    } catch (e) {
      Alert.alert("Error", "Network error during deletion.");
    }
  };

  const renderSettingItem = (icon, title, subtitle, onPress, toggleProps = null, rightAccessory = null) => (
    <TouchableOpacity 
      style={[styles.settingItem, { borderBottomColor: border }]} 
      onPress={onPress}
      disabled={!onPress && !toggleProps}
      activeOpacity={0.7}
    >
      <View style={[styles.iconWrap, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]}>
        <Ionicons name={icon} size={20} color={accent} />
      </View>
      <View style={styles.settingText}>
        <Text style={[styles.settingTitle, { color: textColor }]}>{title}</Text>
        {subtitle && <Text style={[styles.settingSub, { color: muted }]}>{subtitle}</Text>}
      </View>
      {toggleProps ? (
        <Switch 
          value={toggleProps.value} 
          onValueChange={toggleProps.onValueChange} 
          trackColor={{ false: border, true: '#818CF8' }}
          thumbColor={toggleProps.value ? accent : '#f4f3f4'}
        />
      ) : rightAccessory ? (
          rightAccessory
      ) : (
        <Ionicons name="chevron-forward" size={20} color={muted} />
      )}
    </TouchableOpacity>
  );

  if (loading && !profile) {
    return (
      <View style={[styles.container, { backgroundColor: background, justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color={accent} />
      </View>
    );
  }

  const kycStatus = profile?.kycStatus || 'not_submitted';
  const kycText = kycStatus === 'approved' ? 'Verified' : kycStatus === 'pending' ? 'Pending Review' : kycStatus === 'rejected' ? 'Rejection Hub' : 'Identity Verification';
  const kycColor = kycStatus === 'approved' ? '#10B981' : kycStatus === 'pending' ? '#F59E0B' : '#EF4444';

  const avgRating = reviews.length > 0 
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : "5.0";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false}>
        
        {/* Profile Header */}
        <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
               <TouchableOpacity onPress={() => navigation.navigate('Dashboard')} style={styles.headerBackBtn}>
                  <Ionicons name="arrow-back" size={24} color={textColor} />
               </TouchableOpacity>
               <Text style={[styles.headerMainTitle, { color: textColor }]}>Account Profile</Text>
            </View>

            <View style={styles.headerTop}>
              <View style={[styles.avatarContainer, { borderColor: border }]}>
                {profile?.profilePhotoUrl ? (
                  <Image 
                    source={{ uri: profile.profilePhotoUrl.startsWith('http') ? profile.profilePhotoUrl : `${API_ORIGIN}/${profile.profilePhotoUrl}` }} 
                    style={styles.avatar} 
                  />
                ) : (
                  <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarInitials}>
                      {profile?.name?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'L'}
                    </Text>
                  </LinearGradient>
                )}
                {profile?.verifiedBadge && (
                  <View style={[styles.verifiedBadge, { borderColor: background }]}>
                    <Ionicons name="checkmark-circle" size={24} color="#10B981" />
                  </View>
                )}
              </View>

              <View style={styles.headerInfo}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[styles.name, { color: textColor }]}>{profile?.name}</Text>
                    {profile?.verifiedBadge && <Ionicons name="shield-checkmark" size={18} color="#10B981" style={{ marginLeft: 6 }} />}
                  </View>
                  <Text style={[styles.username, { color: muted }]}>@{profile?.username || 'user'}</Text>
                  <View style={[styles.locationRow, { marginTop: 4 }]}>
                    <Ionicons name="location" size={14} color={accent} />
                    <Text style={[styles.locationText, { color: muted }]}>{profile?.city}, {profile?.country || 'Global'}</Text>
                  </View>
              </View>
            </View>

            {/* Profile Summary / Bio */}
            <View style={[styles.summaryBox, { backgroundColor: surface, borderColor: border }]}>
                <Text style={[styles.summaryLabel, { color: accent }]}>BIOGRAPHY</Text>
                <Text style={[styles.bioText, { color: textColor }]}>{profile?.bio || "Legal professional ready to assist with complex cases."}</Text>
                
                {profile?.description ? (
                  <>
                    <View style={[styles.summaryDivider, { backgroundColor: border }]} />
                    <Text style={[styles.summaryLabel, { color: accent }]}>PROFESSIONAL BACKGROUND</Text>
                    <Text style={[styles.descText, { color: muted }]}>{profile.description}</Text>
                  </>
                ) : null}

                {profile?.officeAddress ? (
                  <>
                    <View style={[styles.summaryDivider, { backgroundColor: border }]} />
                    <Text style={[styles.summaryLabel, { color: accent }]}>OFFICE LOCATION</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                       <Ionicons name="business" size={16} color={muted} />
                       <Text style={[styles.descText, { color: textColor, marginLeft: 8, marginTop: 0 }]}>{profile.officeAddress}</Text>
                    </View>
                  </>
                ) : null}
            </View>
        </View>

        {/* KYC Status Banner (Alert) */}
        {kycStatus !== 'approved' && (
            <TouchableOpacity 
              onPress={() => navigation.navigate('KYC')}
              style={[styles.kycBanner, { backgroundColor: kycStatus === 'rejected' ? '#FEF2F2' : '#FFFBEB', borderColor: kycStatus === 'rejected' ? '#FECACA' : '#FEF3C7' }]}>
                <Ionicons name={kycStatus === 'rejected' ? "alert-circle" : "time"} size={20} color={kycStatus === 'rejected' ? '#DC2626' : '#D97706'} />
                <Text style={[styles.kycBannerText, { color: kycStatus === 'rejected' ? '#DC2626' : '#92400E' }]}>
                    {kycStatus === 'rejected' ? 'Verification Rejected. Tap to fix documents.' : 'Account Verification Pending. Reviewing documents...'}
                </Text>
            </TouchableOpacity>
        )}

        {/* Stats Row */}
        <View style={styles.statsRow}>
            <View style={styles.statItem}>
                <Text style={[styles.statNum, { color: textColor }]}>{profile?.experienceYears || 0}</Text>
                <Text style={[styles.statLabel, { color: muted }]}>Exp. Yrs</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statItem}>
                <Text style={[styles.statNum, { color: textColor }]}>{profile?.practiceAreas?.length || 0}</Text>
                <Text style={[styles.statLabel, { color: muted }]}>Expertises</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statItem}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                   <Ionicons name="star" size={16} color="#F59E0B" style={{ marginRight: 4 }} />
                   <Text style={[styles.statNum, { color: textColor }]}>{avgRating}</Text>
                </View>
                <Text style={[styles.statLabel, { color: muted }]}>Rating ({reviews.length})</Text>
            </View>
        </View>

        {/* Client Reviews */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: muted }]}>CLIENT REVIEWS</Text>
          {reviews.length === 0 ? (
            <View style={[styles.card, { backgroundColor: surface, borderColor: border, padding: 24, alignItems: 'center' }]}>
               <Ionicons name="chatbubble-ellipses-outline" size={32} color={muted} />
               <Text style={{ color: muted, marginTop: 12, fontWeight: '500' }}>No reviews received yet.</Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
               {reviews.map((rev) => (
                  <View key={rev._id} style={[styles.card, { backgroundColor: surface, borderColor: border, padding: 16 }]}>
                     <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                        <Text style={[styles.name, { color: textColor, fontSize: 15 }]}>{rev.clientName}</Text>
                        <View style={{ flexDirection: 'row' }}>
                           {[1,2,3,4,5].map(star => (
                             <Ionicons key={star} name={star <= rev.rating ? "star" : "star-outline"} size={14} color="#F59E0B" />
                           ))}
                        </View>
                     </View>
                     <Text style={[styles.bioText, { color: muted, fontSize: 14 }]}>{rev.comment}</Text>
                  </View>
               ))}
            </View>
          )}
        </View>

        {/* Sections */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: muted }]}>PROFESSIONAL ACCOUNT</Text>
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            {renderSettingItem('ribbon-outline', 'Expertise Areas', profile?.practiceAreas?.slice(0, 2).join(', '), () => setIsExpertiseModalVisible(true))}
            {renderSettingItem('shield-checkmark-outline', 'KYC & Documents', kycText, () => navigation.navigate('KYC'), null, (
                <View style={[styles.statusTag, { backgroundColor: kycColor + '20' }]}>
                    <Text style={{ color: kycColor, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' }}>{kycStatus}</Text>
                </View>
            ))}
            {renderSettingItem('calendar-outline', 'Availability Slots', 'Set work hours', () => navigation.navigate('Availability'))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: muted }]}>PRIVATE DETAILS</Text>
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            {renderSettingItem('person-outline', 'Account Information', 'Update name, bio, location', () => navigation.navigate('EditProfile'))}
            {renderSettingItem('call-outline', 'Phone Number', profile?.phone || 'Add phone', () => navigation.navigate('EditProfile'))}
            {renderSettingItem('mail-outline', 'Manage Email', profile?.email, () => {})}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: muted }]}>PREFERENCES</Text>
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            {renderSettingItem('moon-outline', 'Dark Theme', 'Cinematic experience', null, { value: isDark, onValueChange: toggleTheme })}
            {renderSettingItem('notifications-outline', 'Push Notifications', 'Real-time alerts', () => {})}
          </View>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Log Out Securely</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.logoutBtn, { backgroundColor: 'transparent', borderColor: 'transparent', marginTop: 0 }]} 
          onPress={() => setModalMode('delete')}>
          <Text style={[styles.logoutText, { color: muted, fontSize: 13, opacity: 0.6, letterSpacing: 0.5 }]}>DELETE ACCOUNT PERMANENTLY</Text>
        </TouchableOpacity>
        
        <Text style={[styles.version, { color: muted }]}>LawyerHub Professional v2.0</Text>
        
      </ScrollView>

      <ExpertiseModal 
        visible={isExpertiseModalVisible} 
        onClose={() => setIsExpertiseModalVisible(false)} 
        selected={profile?.practiceAreas} 
        onSave={handleUpdateExpertise} 
        isDark={isDark}
      />

      <ActionModal
        visible={modalMode !== null}
        onClose={() => setModalMode(null)}
        onConfirm={(pwd) => {
          if (modalMode === 'logout') logout();
          else handleDeleteAccount(pwd);
        }}
        mode={modalMode}
        isDark={isDark}
      />

      <SuccessModal
        visible={isSuccessModalVisible}
        onClose={logout}
        message="Your account and all associated data have been permanently removed from our systems."
        isDark={isDark}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10 },
  headerBackBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.02)', borderRadius: 12, marginRight: 15 },
  headerMainTitle: { fontSize: 20, fontWeight: '800' },
  headerTop: { flexDirection: 'row', alignItems: 'center' },
  headerInfo: { flex: 1, marginLeft: 20 },
  
  avatarContainer: { width: 88, height: 88, borderRadius: 30, borderWidth: 3 },
  avatar: { width: '100%', height: '100%', borderRadius: 27 },
  avatarPlaceholder: { width: '100%', height: '100%', borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontSize: 32, fontWeight: '900', color: '#FFF' },
  verifiedBadge: { position: 'absolute', bottom: -4, right: -4, backgroundColor: '#FFF', borderRadius: 12, borderWidth: 2 },
  
  name: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  username: { fontSize: 14, fontWeight: '600', marginTop: 1 },
  locationRow: { flexDirection: 'row', alignItems: 'center' },
  locationText: { fontSize: 13, fontWeight: '600', marginLeft: 4 },

  summaryBox: { padding: 20, borderRadius: 24, borderWidth: 1, marginTop: 24 },
  summaryLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  summaryDivider: { height: 1.5, marginVertical: 18 },
  bioText: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  descText: { fontSize: 14, lineHeight: 20, fontWeight: '500' },

  kycBanner: { marginHorizontal: 20, padding: 14, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', marginVertical: 10 },
  kycBannerText: { flex: 1, marginLeft: 10, fontSize: 12, fontWeight: '700' },

  statsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, marginHorizontal: 20, marginBottom: 15 },
  statItem: { alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '900' },
  statLabel: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1, marginTop: 2 },
  divider: { width: 1, height: '60%', backgroundColor: 'rgba(0,0,0,0.05)', alignSelf: 'center' },

  section: { paddingHorizontal: 20, marginBottom: 24 },
  sectionTitle: { fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  
  settingItem: { flexDirection: 'row', alignItems: 'center', padding: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  settingText: { flex: 1 },
  settingTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  settingSub: { fontSize: 12 },
  
  statusTag: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },

  logoutBtn: { marginHorizontal: 20, marginVertical: 20, height: 58, borderRadius: 20, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  logoutText: { color: '#DC2626', fontSize: 16, fontWeight: '800' },
  version: { textAlign: 'center', fontSize: 12, fontWeight: '600', marginBottom: 40 },

  /* Modal Styles */
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { height: height * 0.75, borderTopLeftRadius: 36, borderTopRightRadius: 36, padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontSize: 22, fontWeight: '900' },
  expertItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 18, paddingHorizontal: 12, borderBottomWidth: 1, borderRadius: 12 },
  expertItemText: { fontSize: 16, fontWeight: '700' },
  saveModalBtn: { marginTop: 20, borderRadius: 18, overflow: 'hidden' },
  modalBtnGradient: { height: 60, alignItems: 'center', justifyContent: 'center' },
  modalBtnText: { color: '#FFF', fontSize: 17, fontWeight: '800' },

  /* Action Modal Styles */
  actionCard: { width: width * 0.86, backgroundColor: '#FFF', borderRadius: 32, padding: 28, alignItems: 'center' },
  actionIconStage: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  actionTitle: { fontSize: 22, fontWeight: '900', marginBottom: 12 },
  actionSub: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 24, paddingHorizontal: 10 },
  actionInputWrap: { width: '100%', marginBottom: 24 },
  actionLabel: { fontSize: 11, fontWeight: '800', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 },
  primaryActionBtn: { width: '100%', height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  primaryActionText: { color: '#FFF', fontSize: 17, fontWeight: '800' },
  modalInputWrapper: { height: 56, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginTop: 10 },
  modalInput: { flex: 1, fontSize: 16, fontWeight: '600' },
  actionCancel: { marginTop: 15, padding: 10 },
  actionCancelText: { fontSize: 15, fontWeight: '700' }
});
