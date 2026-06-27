import React, { useState, useContext, useRef, useEffect, useMemo } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  KeyboardAvoidingView, 
  Platform, 
  ScrollView, 
  ActivityIndicator, 
  Dimensions, 
  Animated,
  Image,
  Alert,
  FlatList,
  Modal,
  Keyboard
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Animatable from 'react-native-animatable';
import { Country, State, City } from "country-state-city";
import { AuthContext } from '../context/AuthContext';
import { ThemeContext } from '../context/ThemeContext';
import { API_ORIGIN } from '../utils/config';
import { LAW_EXPERTISES } from '../utils/constants';

const { width, height } = Dimensions.get('window');

// --- Location Modal Component ---
const LocationModal = ({ visible, onClose, type, data, onSelect, isPhoneCode, isDark }) => {
  const textColor = isDark ? "#F8FAFC" : "#0F172A";
  const muted = isDark ? "#94A3B8" : "#64748B";
  const border = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,36,0.08)";
  const inputBg = isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)";
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => { if (!visible) setSearchQuery(""); }, [visible]);

  const filtered = (data || []).filter(item => 
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    (isPhoneCode && item.phonecode && item.phonecode.includes(searchQuery))
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Animatable.View animation="slideInUp" duration={400} style={[styles.modalSheet, { backgroundColor: isDark ? "#1E293B" : "#FFFFFF" }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Select {type}</Text>
            <TouchableOpacity onPress={onClose} style={styles.modalClose}>
              <Ionicons name="close" size={24} color={muted} />
            </TouchableOpacity>
          </View>
          <View style={[styles.searchInputWrap, { backgroundColor: inputBg, borderColor: border }]}>
            <Ionicons name="search" size={20} color={muted} />
            <TextInput 
              style={[styles.searchInput, { color: textColor }]} 
              placeholder={`Search ${type}...`} 
              placeholderTextColor={muted}
              value={searchQuery}
              onChangeText={setSearchQuery} />
          </View>
          <FlatList
            data={filtered}
            keyExtractor={(item, idx) => `${item.name}-${idx}`}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <TouchableOpacity style={[styles.modalItem, { borderBottomColor: border }]} onPress={() => { onSelect(item); setSearchQuery(""); }}>
                <Text style={[styles.modalItemText, { color: textColor }]}>
                  {item.flag || ""} {item.name} {isPhoneCode && item.phonecode ? `(+${item.phonecode})` : ""}
                </Text>
              </TouchableOpacity>
            )}
            initialNumToRender={20}
            ListEmptyComponent={<Text style={{ textAlign: "center", color: muted, padding: 20 }}>No results found</Text>}
          />
        </Animatable.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// --- KYC Notice Modal ---
const KYCNoticeModal = ({ visible, onClose, isDark }) => {
  const textColor = isDark ? "#F8FAFC" : "#0F172A";
  const muted = isDark ? "#94A3B8" : "#64748B";
  const surface = isDark ? "#1E293B" : "#FFFFFF";
  const accent = '#3B82F6';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={[styles.modalBackdrop, { justifyContent: 'center', alignItems: 'center' }]}>
        <Animatable.View animation="zoomIn" duration={400} style={[styles.kycNoticeCard, { backgroundColor: surface }]}>
          <LinearGradient colors={['rgba(59, 130, 246, 0.15)', 'transparent']} style={styles.kycNoticeGradient} />
          <View style={styles.kycIconStage}>
             <Animatable.View animation="bounceIn" delay={300} style={styles.kycIconWrapper}>
                <Ionicons name="ribbon" size={40} color={accent} />
             </Animatable.View>
             <View style={styles.kycIconShadow} />
          </View>
          <Text style={[styles.kycNoticeTitle, { color: textColor }]}>Lawyer Verification</Text>
          <Text style={[styles.kycNoticeSub, { color: muted }]}>
            To join our professional network, please ensure you have your <Text style={{ fontWeight: '800', color: textColor }}>ID/Passport</Text> and <Text style={{ fontWeight: '800', color: textColor }}>Bar Certificate</Text> ready for verification.
          </Text>
          <TouchableOpacity style={styles.kycOkBtn} onPress={onClose}>
            <LinearGradient colors={[accent, '#2563EB']} style={styles.kycOkGradient}>
              <Text style={styles.kycOkText}>I'm Ready</Text>
            </LinearGradient>
          </TouchableOpacity>
        </Animatable.View>
      </View>
    </Modal>
  );
};

export default function SignupScreen({ navigation }) {
  const { login } = useContext(AuthContext);
  const { isDark } = useContext(ThemeContext);

  // Flow State
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorDesc, setErrorDesc] = useState('');

  // Form Data
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [selectedState, setSelectedState] = useState(null);
  const [selectedCity, setSelectedCity] = useState(null);
  const [selectedPhoneCode, setSelectedPhoneCode] = useState("+1");
  
  const [bio, setBio] = useState('');
  const [description, setDescription] = useState('');
  const [idPassport, setIdPassport] = useState(null);
  const [barCert, setBarCert] = useState(null);
  const [selectedExpertises, setSelectedExpertises] = useState([]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [experienceYears, setExperienceYears] = useState('0');
  const [officeAddress, setOfficeAddress] = useState('');

  // Modal States
  const [isCountryModalOpen, setIsCountryModalOpen] = useState(false);
  const [isStateModalOpen, setIsStateModalOpen] = useState(false);
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [isPhoneModalOpen, setIsPhoneModalOpen] = useState(false);
  const [isKYCModalVisible, setIsKYCModalVisible] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const accent = '#3B82F6';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  useEffect(() => {
    setTimeout(() => setIsKYCModalVisible(true), 500);
  }, []);

  const nextStep = () => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setStep(s => s + 1);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  };

  const prevStep = () => {
    if (step === 1) {
      navigation.goBack();
      return;
    }
    Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setStep(s => s - 1);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  };

  // --- API Handlers ---

  const handleSendOTP = async () => {
    if (!email || !email.includes('@')) {
      setErrorDesc('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    setErrorDesc('');
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() })
      });
      const data = await res.json();
      if (res.ok) {
        nextStep();
      } else {
        setErrorDesc(data.message || 'Verification failed.');
      }
    } catch (err) {
      setErrorDesc('Network error. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (otp.length < 6) {
      setErrorDesc('Enter the 6-digit code.');
      return;
    }
    setLoading(true);
    setErrorDesc('');
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp })
      });
      const data = await res.json();
      if (res.ok) {
        nextStep();
      } else {
        setErrorDesc(data.message || 'Invalid code.');
      }
    } catch (err) {
      setErrorDesc('Network error.');
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async (setter) => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.7,
    });
    if (!result.canceled) {
      setter(result.assets[0]);
    }
  };

  const validatePassword = (pw) => {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    return regex.test(pw);
  };

  const handleFinalSignup = async () => {
    if (!validatePassword(password)) {
      setErrorDesc('Password is too weak. Mixed case, number, and special char required.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorDesc('Passwords do not match.');
      return;
    }

    setLoading(true);
    setErrorDesc('');

    try {
      const formData = new FormData();
      formData.append('email', email.trim().toLowerCase());
      formData.append('password', password);
      formData.append('name', name.trim());
      formData.append('username', username.trim().toLowerCase());
      formData.append('phone', `${selectedPhoneCode} ${phone.trim()}`);
      formData.append('country', selectedCountry?.name || '');
      formData.append('city', selectedCity?.name || '');
      formData.append('bio', bio);
      formData.append('description', description);
      formData.append('experienceYears', experienceYears);
      formData.append('officeAddress', officeAddress);
      
      selectedExpertises.forEach(exp => formData.append('practiceAreas[]', exp));

      if (profilePhoto) {
        const localUri = profilePhoto.uri;
        const filename = localUri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        formData.append('profilePhoto', { uri: localUri, name: filename, type: match ? `image/${match[1]}` : `image` });
      }

      if (idPassport) {
        const localUri = idPassport.uri;
        const filename = localUri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        formData.append('idPassport', { uri: localUri, name: filename, type: match ? `image/${match[1]}` : `image` });
      }

      if (barCert) {
        const localUri = barCert.uri;
        const filename = localUri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        formData.append('barCertificate', { uri: localUri, name: filename, type: match ? `image/${match[1]}` : `image` });
      }

      const res = await fetch(`${API_ORIGIN}/lawyers/create`, {
        method: 'POST',
        body: formData,
        headers: { 'Accept': 'application/json' },
      });

      const data = await res.json();
      if (res.ok && data.success) {
        await login(data.data.lawyer, data.data.token);
      } else {
        setErrorDesc(data.message || 'Signup failed.');
      }
    } catch (err) {
      setErrorDesc('Critical error during setup.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // --- Step Components ---

  const renderStep1 = () => (
    <View style={styles.stepContainer}>
      <Animatable.Text animation="fadeInDown" style={[styles.stepTitle, { color: textColor }]}>Email <Text style={{color: accent}}>Verification</Text></Animatable.Text>
      <Animatable.Text animation="fadeIn" delay={200} style={[styles.stepSubtitle, { color: muted }]}>We need to verify your identity before you join our professional network.</Animatable.Text>
      
      <View style={styles.inputWrapper}>
        <Ionicons name="mail-outline" size={20} color={accent} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, { color: textColor }]}
          placeholder="your@email.com"
          placeholderTextColor={muted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={handleSendOTP} disabled={loading}>
        <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send Code</Text>}
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContainer}>
      <Text style={[styles.stepTitle, { color: textColor }]}>Check <Text style={{color: accent}}>Inbox</Text></Text>
      <Text style={[styles.stepSubtitle, { color: muted }]}>Enter the 6-digit code sent to your email.</Text>
      
      <View style={styles.inputWrapper}>
        <Ionicons name="keypad-outline" size={20} color={accent} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, { color: textColor, letterSpacing: 8, textAlign: 'center' }]}
          placeholder="000000"
          placeholderTextColor={muted}
          value={otp}
          onChangeText={setOtp}
          maxLength={6}
          keyboardType="number-pad"
        />
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={handleVerifyOTP} disabled={loading}>
        <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verify Email</Text>}
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  const renderStep3 = () => (
    <View style={styles.stepContainer}>
      <Text style={[styles.stepTitle, { color: textColor }]}>Personal <Text style={{color: accent}}>Profile</Text></Text>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Full Name</Text>
          <TextInput style={[styles.inputBox, { backgroundColor: surface, borderColor: border, color: textColor }]} value={name} onChangeText={setName} placeholder="John Doe" placeholderTextColor={muted} />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Username</Text>
          <TextInput style={[styles.inputBox, { backgroundColor: surface, borderColor: border, color: textColor }]} value={username} onChangeText={setUsername} autoCapitalize="none" placeholder="johndoe" placeholderTextColor={muted} />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Phone Number</Text>
          <View style={[styles.inputBox, { backgroundColor: surface, borderColor: border, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 0 }]}>
              <TouchableOpacity 
                style={styles.countryPickerTrigger}
                onPress={() => setIsPhoneModalOpen(true)}>
                <Text style={{ color: textColor, fontWeight: '700' }}>{selectedPhoneCode}</Text>
                <Ionicons name="chevron-down" size={14} color={muted} style={{ marginLeft: 4 }} />
              </TouchableOpacity>
              <TextInput style={{ flex: 1, color: textColor, fontSize: 16, paddingLeft: 10 }} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="234 567 890" placeholderTextColor={muted} />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Country</Text>
          <TouchableOpacity 
            style={[styles.inputBox, { backgroundColor: surface, borderColor: border, justifyContent: 'center' }]} 
            onPress={() => setIsCountryModalOpen(true)}>
            <Text style={{ color: selectedCountry ? textColor : muted, fontSize: 16 }}>{selectedCountry ? selectedCountry.name : "Select Country"}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.fieldRow}>
          <View style={[styles.fieldGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: muted }]}>Province / State</Text>
            <TouchableOpacity 
              disabled={!selectedCountry}
              style={[styles.inputBox, { backgroundColor: surface, borderColor: border, justifyContent: 'center', opacity: selectedCountry ? 1 : 0.5 }]} 
              onPress={() => setIsStateModalOpen(true)}>
              <Text style={{ color: selectedState ? textColor : muted, fontSize: 16 }} numberOfLines={1}>{selectedState ? selectedState.name : "Select"}</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.fieldGroup, { flex: 1, marginLeft: 10 }]}>
            <Text style={[styles.label, { color: muted }]}>City</Text>
            <TouchableOpacity 
              disabled={!selectedState}
              style={[styles.inputBox, { backgroundColor: surface, borderColor: border, justifyContent: 'center', opacity: selectedState ? 1 : 0.5 }]} 
              onPress={() => setIsCityModalOpen(true)}>
              <Text style={{ color: selectedCity ? textColor : muted, fontSize: 16 }} numberOfLines={1}>{selectedCity ? selectedCity.name : "Select"}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Bio (Short)</Text>
          <TextInput style={[styles.inputBox, { backgroundColor: surface, borderColor: border, color: textColor, height: 80, textAlignVertical: 'top', paddingTop: 12 }]} value={bio} onChangeText={setBio} multiline placeholder="Tell us about yourself..." placeholderTextColor={muted} />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Full Description (Optional)</Text>
          <TextInput style={[styles.inputBox, { backgroundColor: surface, borderColor: border, color: textColor, height: 120, textAlignVertical: 'top', paddingTop: 12 }]} value={description} onChangeText={setDescription} multiline placeholder="Your practice history, education, etc." placeholderTextColor={muted} />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Experience Years</Text>
          <View style={[styles.inputBox, { backgroundColor: surface, borderColor: border, flexDirection: 'row', alignItems: 'center' }]}>
              <Ionicons name="time-outline" size={18} color={accent} style={{ marginLeft: 12 }} />
              <TextInput 
                style={{ flex: 1, color: textColor, fontSize: 16, paddingLeft: 10 }} 
                value={experienceYears} 
                onChangeText={setExperienceYears} 
                keyboardType="number-pad" 
                placeholder="1" 
                placeholderTextColor={muted} 
              />
              <Text style={{ marginRight: 15, color: muted, fontWeight: '700' }}>Years</Text>
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: muted }]}>Office Location Address</Text>
          <View style={[styles.inputBox, { backgroundColor: surface, borderColor: border, flexDirection: 'row', alignItems: 'center' }]}>
              <Ionicons name="business-outline" size={18} color={accent} style={{ marginLeft: 12 }} />
              <TextInput 
                style={{ flex: 1, color: textColor, fontSize: 16, paddingLeft: 10 }} 
                value={officeAddress} 
                onChangeText={setOfficeAddress} 
                placeholder="Suite 500, Legal Plaza, NYC" 
                placeholderTextColor={muted} 
              />
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      <TouchableOpacity style={styles.primaryBtn} onPress={nextStep}>
        <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
          <Text style={styles.btnText}>Next: Credentials</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  const renderStep4 = () => (
    <View style={styles.stepContainer}>
      <Text style={[styles.stepTitle, { color: textColor }]}>Professional <Text style={{color: accent}}>KYC</Text></Text>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={[styles.sectionLabel, { color: textColor }]}>Upload Documents</Text>
        <View style={styles.uploadRow}>
          <TouchableOpacity style={[styles.uploadBox, { backgroundColor: surface, borderColor: idPassport ? accent : border }]} onPress={() => pickImage(setIdPassport)}>
             {idPassport ? <Image source={{ uri: idPassport.uri }} style={styles.uploadPreview} /> : <Ionicons name="person-circle-outline" size={32} color={muted} />}
             <Text style={[styles.uploadText, { color: idPassport ? accent : muted }]}>ID / Passport</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.uploadBox, { backgroundColor: surface, borderColor: barCert ? accent : border }]} onPress={() => pickImage(setBarCert)}>
             {barCert ? <Image source={{ uri: barCert.uri }} style={styles.uploadPreview} /> : <Ionicons name="ribbon-outline" size={32} color={muted} />}
             <Text style={[styles.uploadText, { color: barCert ? accent : muted }]}>Bar Certificate</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionLabel, { color: textColor, marginTop: 20 }]}>Areas of Expertise</Text>
        <View style={styles.expertiseContainer}>
          {LAW_EXPERTISES.map((exp, idx) => (
            <TouchableOpacity 
              key={idx} 
              style={[styles.expertChip, { 
                backgroundColor: selectedExpertises.includes(exp) ? accent : surface,
                borderColor: selectedExpertises.includes(exp) ? accent : border
              }]}
              onPress={() => {
                if (selectedExpertises.includes(exp)) {
                  setSelectedExpertises(s => s.filter(i => i !== exp));
                } else {
                  setSelectedExpertises(s => [...s, exp]);
                }
              }}
            >
              <Text style={[styles.chipText, { color: selectedExpertises.includes(exp) ? '#fff' : muted }]}>{exp}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <TouchableOpacity 
        style={styles.primaryBtn} 
        onPress={() => {
          if (!idPassport || !barCert) {
            setErrorDesc('Please upload both your ID/Passport and Bar Certificate to continue.');
            return;
          }
          nextStep();
        }}>
        <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
          <Text style={styles.btnText}>Next: Security</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  const renderStep5 = () => (
    <View style={styles.stepContainer}>
      <Text style={[styles.stepTitle, { color: textColor }]}>Security <Text style={{color: accent}}>Shield</Text></Text>
      <Text style={[styles.stepSubtitle, { color: muted }]}>Set a strong password to protect your account.</Text>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: muted }]}>Password</Text>
        <View style={[styles.inputBox, { backgroundColor: surface, borderColor: border, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 0 }]}>
          <TextInput 
            style={{ flex: 1, color: textColor, fontSize: 16, fontWeight: '500', paddingHorizontal: 16 }} 
            value={password} 
            onChangeText={setPassword} 
            secureTextEntry={!showPassword} 
            placeholder="Mixed case, numbers & special"
            placeholderTextColor={muted}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 10 }}>
            <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={muted} />
          </TouchableOpacity>
        </View>
        <View style={styles.complexityRow}>
            <View style={[styles.complexBar, { backgroundColor: password.length > 5 ? '#10B981' : border }]} />
            <View style={[styles.complexBar, { backgroundColor: /[A-Z]/.test(password) ? '#10B981' : border }]} />
            <View style={[styles.complexBar, { backgroundColor: /[0-9]/.test(password) ? '#10B981' : border }]} />
            <View style={[styles.complexBar, { backgroundColor: /[@$!%*?&]/.test(password) ? '#10B981' : border }]} />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: muted }]}>Confirm Password</Text>
        <View style={[styles.inputBox, { backgroundColor: surface, borderColor: border, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 0 }]}>
          <TextInput 
            style={{ flex: 1, color: textColor, fontSize: 16, fontWeight: '500', paddingHorizontal: 16 }} 
            value={confirmPassword} 
            onChangeText={setConfirmPassword} 
            secureTextEntry={!showConfirmPassword} 
            placeholder="Confirm password" 
            placeholderTextColor={muted} 
          />
          <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={{ padding: 10 }}>
            <Ionicons name={showConfirmPassword ? "eye-off-outline" : "eye-outline"} size={20} color={muted} />
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={nextStep}>
        <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
          <Text style={styles.btnText}>Set Profile Photo</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  const renderStep6 = () => (
    <View style={styles.stepContainer}>
      <Text style={[styles.stepTitle, { color: textColor }]}>Final <Text style={{color: accent}}>Touch</Text></Text>
      <Text style={[styles.stepSubtitle, { color: muted }]}>Your profile photo is how clients will recognize you. (Optional)</Text>

      <View style={styles.photoUploadContainer}>
        <TouchableOpacity style={styles.imageBox} onPress={() => pickImage(setProfilePhoto)}>
            {profilePhoto ? (
                <Image source={{ uri: profilePhoto.uri }} style={styles.mainPreview} />
            ) : (
                <View style={[styles.avatarPlaceholder, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]}>
                    <Text style={[styles.placeholderText, { color: muted }]}>{name.charAt(0) || 'L'}</Text>
                    <View style={styles.editBadge}>
                        <Ionicons name="camera" size={16} color="#fff" />
                    </View>
                </View>
            )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={handleFinalSignup} disabled={loading}>
        <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Complete Signup</Text>}
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <LinearGradient colors={isDark ? ['#1E293B', '#0F172A'] : ['#EEF2FF', '#F8FAFC']} style={StyleSheet.absoluteFill} />
        
        <View style={styles.headerBar}>
            <TouchableOpacity style={styles.iconBtn} onPress={prevStep}>
                <Ionicons name="arrow-back" size={24} color={textColor} />
            </TouchableOpacity>
            <View style={styles.progressContainer}>
                {[1,2,3,4,5,6].map(i => (
                    <View key={i} style={[styles.progBar, { backgroundColor: step >= i ? accent : isDark ? '#334155' : '#E2E8F0' }]} />
                ))}
            </View>
        </View>

        {errorDesc ? (
            <Animatable.View animation="shake" style={styles.errorBanner}>
                <Text style={styles.errorText}>{errorDesc}</Text>
            </Animatable.View>
        ) : null}

        <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
            {step === 1 && renderStep1()}
            {step === 2 && renderStep2()}
            {step === 3 && renderStep3()}
            {step === 4 && renderStep4()}
            {step === 5 && renderStep5()}
            {step === 6 && renderStep6()}
        </Animated.View>

        {/* --- MODALS --- */}
        <KYCNoticeModal 
          visible={isKYCModalVisible} 
          onClose={() => setIsKYCModalVisible(false)} 
          isDark={isDark} 
        />
        <LocationModal 
          visible={isPhoneModalOpen} 
          onClose={() => setIsPhoneModalOpen(false)} 
          type="Country Code"
          data={Country.getAllCountries()} 
          onSelect={(itm) => { setSelectedPhoneCode(`+${itm.phonecode}`); setIsPhoneModalOpen(false); }} 
          isPhoneCode
          isDark={isDark}
        />
        <LocationModal 
          visible={isCountryModalOpen} 
          onClose={() => setIsCountryModalOpen(false)} 
          type="Country"
          data={Country.getAllCountries()} 
          onSelect={(itm) => { setSelectedCountry(itm); setSelectedState(null); setSelectedCity(null); setSelectedPhoneCode(`+${itm.phonecode}`); setIsCountryModalOpen(false); }} 
          isDark={isDark}
        />
        <LocationModal 
          visible={isStateModalOpen} 
          onClose={() => setIsStateModalOpen(false)} 
          type="State"
          data={selectedCountry ? State.getStatesOfCountry(selectedCountry.isoCode) : []} 
          onSelect={(itm) => { setSelectedState(itm); setSelectedCity(null); setIsStateModalOpen(false); }} 
          isDark={isDark}
        />
        <LocationModal 
          visible={isCityModalOpen} 
          onClose={() => setIsCityModalOpen(false)} 
          type="City"
          data={selectedState ? City.getCitiesOfState(selectedCountry.isoCode, selectedState.isoCode) : []} 
          onSelect={(itm) => { setSelectedCity(itm); setIsCityModalOpen(false); }} 
          isDark={isDark}
        />

      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, marginBottom: 20 },
  iconBtn: { width: 44, height: 44, justifyContent: 'center' },
  progressContainer: { flex: 1, flexDirection: 'row', gap: 6, marginLeft: 10 },
  progBar: { flex: 1, height: 4, borderRadius: 2 },
  errorBanner: { backgroundColor: '#FEE2E2', marginHorizontal: 24, padding: 12, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#FECACA' },
  errorText: { color: '#DC2626', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  stepContainer: { flex: 1, paddingHorizontal: 24 },
  stepTitle: { fontSize: 32, fontWeight: '900', letterSpacing: -1, marginBottom: 12 },
  stepSubtitle: { fontSize: 16, lineHeight: 24, marginBottom: 30 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: 18, paddingHorizontal: 20, height: 64, borderWidth: 1, borderColor: 'rgba(0,0,0,0.05)', marginBottom: 24 },
  inputIcon: { marginRight: 15 },
  input: { flex: 1, fontSize: 18, fontWeight: '600' },
  primaryBtn: { height: 60, borderRadius: 18, overflow: 'hidden', marginTop: 'auto', marginBottom: 20, shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 15, elevation: 8 },
  btnGradient: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  fieldGroup: { marginBottom: 20 },
  fieldRow: { flexDirection: 'row', marginBottom: 5 },
  label: { fontSize: 13, fontWeight: '800', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  inputBox: { height: 56, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, fontWeight: '500' },
  countryPickerTrigger: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderRightWidth: 1.5, borderRightColor: 'rgba(0,0,0,0.05)', height: '100%' },
  sectionLabel: { fontSize: 18, fontWeight: '800', marginBottom: 15 },
  uploadRow: { flexDirection: 'row', gap: 15 },
  uploadBox: { flex: 1, height: 120, borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  uploadPreview: { width: '100%', height: '100%', borderRadius: 18 },
  uploadText: { fontSize: 12, fontWeight: '700', marginTop: 8 },
  expertiseContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 20 },
  expertChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 99, borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: '700' },
  complexityRow: { flexDirection: 'row', gap: 4, marginTop: 8 },
  complexBar: { flex: 1, height: 4, borderRadius: 2 },
  photoUploadContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 40 },
  imageBox: { width: 160, height: 160 },
  mainPreview: { width: 160, height: 160, borderRadius: 80 },
  avatarPlaceholder: { width: 160, height: 160, borderRadius: 80, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  placeholderText: { fontSize: 64, fontWeight: '900' },
  editBadge: { position: 'absolute', bottom: 5, right: 5, width: 36, height: 36, borderRadius: 18, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  
  /* Location Modal Styles */
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalSheet: { height: height * 0.88, borderTopLeftRadius: 36, borderTopRightRadius: 36, padding: 24, paddingBottom: 0 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 22, fontWeight: "900", letterSpacing: -0.5 },
  modalClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: 20 },
  searchInputWrap: { flexDirection: "row", alignItems: "center", borderRadius: 18, paddingHorizontal: 16, height: 56, marginBottom: 16, borderWidth: 1.5 },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 16, fontWeight: '600' },
  modalItem: { paddingVertical: 18, borderBottomWidth: 1 },
  modalItemText: { fontSize: 17, fontWeight: "600" },

  /* KYC Notice Modal Styles */
  kycNoticeCard: { width: width * 0.85, padding: 32, borderRadius: 36, alignItems: 'center', overflow: 'hidden' },
  kycNoticeGradient: { ...StyleSheet.absoluteFillObject, height: 150 },
  kycIconStage: { alignItems: 'center', marginBottom: 24, marginTop: 10 },
  kycIconWrapper: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.1, shadowRadius: 20, elevation: 12 },
  kycIconShadow: { width: 40, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.05)', marginTop: 8 },
  kycNoticeTitle: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5, marginBottom: 12 },
  kycNoticeSub: { fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 30 },
  kycOkBtn: { width: '100%', height: 60, borderRadius: 20, overflow: 'hidden' },
  kycOkGradient: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  kycOkText: { color: '#FFF', fontSize: 17, fontWeight: '800' }
});
