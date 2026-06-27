import React, { useContext, useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

export default function KYCScreen({ navigation }) {
  const { isDark } = useContext(ThemeContext);
  const { token, user } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [kycStatus, setKycStatus] = useState('not_submitted');
  const [rejectionReason, setRejectionReason] = useState('');

  const [idDoc, setIdDoc] = useState(null);
  const [licenseDoc, setLicenseDoc] = useState(null);

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const accent = '#4F46E5';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  const fetchKYC = useCallback(async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/me/kyc`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.data?.lawyer) {
        setKycStatus(data.data.lawyer.kycStatus || 'not_submitted');
        setRejectionReason(data.data.lawyer.rejectionReason || '');
      }
    } catch (e) {
      console.warn("Fetch KYC error", e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      fetchKYC();
    }, [fetchKYC])
  );

  const pickDocument = async (type) => {
    if (kycStatus === 'pending') {
      Alert.alert("Request Pending", "Your documents are currently under review. You cannot edit them at this time.");
      return;
    }
    
    if (kycStatus === 'approved') {
      const confirm = await new Promise((resolve) => {
        Alert.alert(
          "Warning", 
          "Updating your professional documents will revoke your Verified status until the new documents are reviewed by an Admin. Proceed?",
          [
            { text: "Cancel", onPress: () => resolve(false), style: "cancel" },
            { text: "Proceed", onPress: () => resolve(true) }
          ]
        );
      });
      if (!confirm) return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
      });

      if (!result.canceled) {
        if (type === 'id') setIdDoc(result.assets[0]);
        else setLicenseDoc(result.assets[0]);
      }
    } catch (err) {
      Alert.alert("Permission", "Media library access is required.");
    }
  };

  const handleSubmit = async () => {
    if (!idDoc || !licenseDoc) {
      Alert.alert("Missing Documents", "Please select both your ID and License documents.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      
      const idName = idDoc.uri.split('/').pop();
      const idMatch = /\.(\w+)$/.exec(idName);
      formData.append('idPassport', {
        uri: idDoc.uri,
        name: idName,
        type: idMatch ? `image/${idMatch[1]}` : `image`
      });

      const licName = licenseDoc.uri.split('/').pop();
      const licMatch = /\.(\w+)$/.exec(licName);
      formData.append('barCertificate', {
        uri: licenseDoc.uri,
        name: licName,
        type: licMatch ? `image/${licMatch[1]}` : `image`
      });

      const res = await fetch(`${API_ORIGIN}/lawyers/me/kyc`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Accept': 'application/json',
        },
        body: formData
      });

      const data = await res.json();
      if (res.ok) {
        Alert.alert("Submitted", "Your documents have been sent for review.");
        fetchKYC();
      } else {
        Alert.alert("Error", data.message || "Upload failed");
      }
    } catch (e) {
      Alert.alert("Error", "Network error during upload.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatus = () => {
    const isApproved = kycStatus === 'approved';
    const isRejected = kycStatus === 'rejected';
    const isPending = kycStatus === 'pending';

    if (kycStatus === 'not_submitted') return null;

    const bgColor = isApproved ? '#ECFDF5' : isRejected ? '#FEF2F2' : '#FFFBEB';
    const strokeColor = isApproved ? '#A7F3D0' : isRejected ? '#FECACA' : '#FDE68A';
    const txtColor = isApproved ? '#059669' : isRejected ? '#DC2626' : '#D97706';
    const icon = isApproved ? 'checkmark-circle' : isRejected ? 'close-circle' : 'time';

    return (
      <View style={[styles.statusBox, { backgroundColor: bgColor, borderColor: strokeColor }]}>
        <Ionicons name={icon} size={40} color={txtColor} style={{ marginBottom: 12 }} />
        <Text style={[styles.statusTitle, { color: txtColor }]}>
           {isApproved ? 'Identity Verified' : isRejected ? 'Verification Rejected' : 'Under Review'}
        </Text>
        <Text style={[styles.statusDesc, { color: txtColor }]}>
           {isApproved 
              ? 'Congratulations! Your professional account is fully verified.' 
              : isRejected 
                 ? `Admin Note: ${rejectionReason || 'Documents were invalid or unclear. Please resubmit.'}`
                 : 'We are reviewing your credentials. You will get a notification once approved.'}
        </Text>
      </View>
    );
  };

  const isLocked = kycStatus === 'pending';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]} edges={['top']}>
      
      <View style={[styles.header, { backgroundColor: surface, borderBottomColor: border }]}>
         <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={textColor} />
         </TouchableOpacity>
         <Text style={[styles.headerTitle, { color: textColor }]}>Professional Verification</Text>
         <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        
        {loading ? (
             <ActivityIndicator size="large" color={accent} style={{ marginTop: 40 }} />
        ) : (
          <>
             {renderStatus()}

             {(kycStatus === 'not_submitted' || kycStatus === 'rejected' || kycStatus === 'approved') && (
                <View style={[styles.uploadSection, { backgroundColor: surface, borderColor: border, opacity: isLocked ? 0.6 : 1 }]}>
                   <View className="mb-6">
                       <Text style={[styles.sectionTitle, { color: textColor }]}>{kycStatus === 'approved' ? 'Update Credentials' : 'Submit Credentials'}</Text>
                       <Text style={[styles.sectionDesc, { color: muted }]}>Please upload high-quality photos of your legal documents.</Text>
                   </View>

                   <View style={styles.uploadCards}>
                       <TouchableOpacity 
                         disabled={isLocked}
                         style={[styles.uploadBox, { borderColor: idDoc ? accent : border, backgroundColor: isDark ? '#1E293B' : '#F8FAFC' }]} 
                         onPress={() => pickDocument('id')}
                       >
                         {idDoc ? (
                             <Image source={{ uri: idDoc.uri }} style={styles.previewImg} />
                         ) : (
                             <View style={styles.placeholderBox}>
                                 <Ionicons name="id-card-outline" size={36} color={muted} />
                                 <Text style={[styles.uploadBoxTitle, { color: textColor }]}>National ID / Passport</Text>
                                 <Text style={[styles.uploadBoxSub, { color: muted }]}>{isLocked ? 'Reviewing...' : 'Front side photo'}</Text>
                             </View>
                         )}
                         {idDoc && <View style={styles.checkBadge}><Ionicons name="checkmark" size={14} color="#FFF" /></View>}
                       </TouchableOpacity>

                       <TouchableOpacity 
                         disabled={isLocked}
                         style={[styles.uploadBox, { borderColor: licenseDoc ? accent : border, backgroundColor: isDark ? '#1E293B' : '#F8FAFC' }]} 
                         onPress={() => pickDocument('license')}
                       >
                         {licenseDoc ? (
                             <Image source={{ uri: licenseDoc.uri }} style={styles.previewImg} />
                         ) : (
                             <View style={styles.placeholderBox}>
                                 <Ionicons name="ribbon-outline" size={36} color={muted} />
                                 <Text style={[styles.uploadBoxTitle, { color: textColor }]}>Law License</Text>
                                 <Text style={[styles.uploadBoxSub, { color: muted }]}>{isLocked ? 'Reviewing...' : 'Bar certification'}</Text>
                             </View>
                         )}
                         {licenseDoc && <View style={styles.checkBadge}><Ionicons name="checkmark" size={14} color="#FFF" /></View>}
                       </TouchableOpacity>
                   </View>

                   {!isLocked && (
                    <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
                      <LinearGradient colors={[accent, '#3730A3']} style={styles.submitGradient}>
                         {submitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.submitText}>Submit for Verification</Text>}
                      </LinearGradient>
                    </TouchableOpacity>
                   )}
                </View>
             )}

             {kycStatus === 'pending' && (
                 <View style={styles.pendingHint}>
                     <Ionicons name="lock-closed-outline" size={24} color={accent} />
                     <View style={{ flex: 1, marginLeft: 15 }}>
                        <Text style={[styles.pendingHintTitle, { color: textColor }]}>Verification in Progress</Text>
                        <Text style={[styles.pendingHintText, { color: muted }]}>
                            Documentation editing is locked while our team reviews your credentials. This ensures the integrity of your verification request.
                        </Text>
                     </View>
                 </View>
             )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  
  scroll: { padding: 20, paddingBottom: 60 },
  
  statusBox: { padding: 30, borderRadius: 24, borderWidth: 1, alignItems: 'center', marginBottom: 24 },
  statusTitle: { fontSize: 22, fontWeight: '900', marginBottom: 10, textAlign: 'center' },
  statusDesc: { fontSize: 14, textAlign: 'center', lineHeight: 22, fontWeight: '600' },

  uploadSection: { padding: 24, borderRadius: 28, borderWidth: 1 },
  sectionTitle: { fontSize: 20, fontWeight: '900', marginBottom: 4 },
  sectionDesc: { fontSize: 13, marginBottom: 24, fontWeight: '500' },

  uploadCards: { gap: 16, marginBottom: 24 },
  uploadBox: { borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', overflow: 'hidden', height: 160 },
  placeholderBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  previewImg: { width: '100%', height: '100%' },
  uploadBoxTitle: { fontSize: 15, fontWeight: '800', marginTop: 10 },
  uploadBoxSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  checkBadge: { position: 'absolute', top: 12, right: 12, width: 24, height: 24, borderRadius: 12, backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center' },

  submitBtn: { borderRadius: 18, overflow: 'hidden', shadowColor: '#4F46E5', shadowOffset: { width:0, height:6 }, shadowOpacity:0.3, shadowRadius:12, elevation: 6 },
  submitGradient: { height: 64, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFF', fontSize: 16, fontWeight: '900', letterSpacing: 0.5 },

  pendingHint: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginTop: 20, 
    padding: 20, 
    borderRadius: 20, 
    backgroundColor: 'rgba(79, 70, 229, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.1)'
  },
  pendingHintTitle: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  pendingHintText: { fontSize: 12, fontWeight: '600', lineHeight: 18 }
});
