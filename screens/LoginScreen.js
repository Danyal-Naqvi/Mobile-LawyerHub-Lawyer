import React, { useState, useContext, useEffect } from 'react';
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
  StatusBar
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';
import { AuthContext } from '../context/AuthContext';
import { ThemeContext } from '../context/ThemeContext';
import { API_ORIGIN } from '../utils/config';
import { registerPushTokenWithJwt } from '../hooks/usePushNotifications';

const { width, height } = Dimensions.get('window');

export default function LoginScreen({ navigation }) {
  const { login } = useContext(AuthContext);
  const { isDark } = useContext(ThemeContext);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorDesc, setErrorDesc] = useState('');

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.85)';
  const border = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)';
  const accent = '#3B82F6'; 
  const bgGradient = isDark ? ['#0F172A', '#0C4A6E', '#020617'] : ['#F0F9FF', '#E0F2FE', '#F8FAFC'];

  const handleLogin = async () => {
    if (!email || !password) {
      setErrorDesc('Please enter both email and password.');
      return;
    }

    setLoading(true);
    setErrorDesc('');

    try {
      const response = await fetch(`${API_ORIGIN}/lawyers/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        await login(data.data.lawyer, data.data.token);
        registerPushTokenWithJwt(`${API_ORIGIN}/lawyers/push-token`, data.data.token).catch(() => {});
      } else {
        setErrorDesc(data.message || 'Login failed.');
      }
    } catch (err) {
      setErrorDesc('Unable to connect to the server.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} transparent backgroundColor="transparent" />
      <LinearGradient colors={bgGradient} style={StyleSheet.absoluteFill} />
      
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            
            <Animatable.View animation="fadeInDown" duration={1000} style={styles.header}>
              <LinearGradient colors={['#3B82F6', '#2563EB']} style={styles.logoWrap}>
                <Ionicons name="briefcase" size={36} color="#FFF" />
              </LinearGradient>
              <Animatable.Text animation="fadeInUp" delay={300} style={[styles.title, { color: textColor }]}>Lawyer Portal</Animatable.Text>
              <Animatable.Text animation="fadeInUp" delay={500} style={[styles.subtitle, { color: muted }]}>Access your professional dashboard and client consultations.</Animatable.Text>
            </Animatable.View>

            <Animatable.View animation="fadeInUp" delay={700} style={[styles.glassCard, { backgroundColor: surface, borderColor: border }]}>
              {errorDesc ? (
                <Animatable.View animation="shake" style={styles.errorBox}>
                   <Ionicons name="alert-circle" size={18} color="#EF4444" />
                   <Text style={styles.errorText}>{errorDesc}</Text>
                </Animatable.View>
              ) : null}

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: muted }]}>Professional Email</Text>
                <View style={[styles.inputWrapper, { backgroundColor: isDark ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.03)', borderColor: border }]}>
                  <Ionicons name="mail-outline" size={20} color={accent} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: textColor }]}
                    placeholder="attorney@lawyerhub.com"
                    placeholderTextColor={muted}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: muted }]}>Secure Password</Text>
                <View style={[styles.inputWrapper, { backgroundColor: isDark ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.03)', borderColor: border }]}>
                  <Ionicons name="lock-closed-outline" size={20} color={accent} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: textColor }]}
                    placeholder="••••••••"
                    placeholderTextColor={muted}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={setPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                    <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={muted} />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => navigation.navigate('ForgotPassword')}
                style={styles.forgotLink}
              >
                <Text style={[styles.forgotText, { color: accent }]}>Forgot password?</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.loginBtn}
                activeOpacity={0.9}
                onPress={handleLogin}
                disabled={loading}
              >
                <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={styles.btnGradient}>
                  {loading ? <ActivityIndicator color="#FFF" /> : (
                    <View style={styles.btnRow}>
                      <Text style={styles.btnText}>Sign In</Text>
                      <Ionicons name="arrow-forward" size={18} color="#FFF" style={{ marginLeft: 8 }} />
                    </View>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </Animatable.View>

            <Animatable.View animation="fadeIn" delay={1200} style={styles.footer}>
              <Text style={[styles.footerText, { color: muted }]}>Interested in joining?</Text>
              <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
                <Text style={[styles.link, { color: accent }]}> Apply as an Expert</Text>
              </TouchableOpacity>
            </Animatable.View>

          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1 },
  scroll: { flexGrow: 1, padding: 24, justifyContent: 'center', paddingTop: 60 },
  header: { alignItems: 'center', marginBottom: 36 },
  logoWrap: { 
    width: 80, height: 80, borderRadius: 28, alignItems: 'center', 
    justifyContent: 'center', marginBottom: 20, 
    shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 10 }, 
    shadowOpacity: 0.4, shadowRadius: 15, elevation: 12 
  },
  title: { fontSize: 32, fontWeight: '900', marginBottom: 10, letterSpacing: -0.5 },
  subtitle: { fontSize: 16, textAlign: 'center', lineHeight: 24, paddingHorizontal: 20 },
  
  glassCard: { 
    padding: 24, borderRadius: 32, borderWidth: 1, 
    shadowColor: '#000', shadowOffset: { width: 0, height: 20 }, 
    shadowOpacity: 0.1, shadowRadius: 30, elevation: 10 
  },
  
  errorBox: { flexDirection: 'row', backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: 14, borderRadius: 16, borderLeftWidth: 4, borderLeftColor: '#EF4444', alignItems: 'center', marginBottom: 24 },
  errorText: { color: '#EF4444', flex: 1, marginLeft: 10, fontSize: 13, fontWeight: '700' },
  
  formGroup: { marginBottom: 20 },
  label: { fontSize: 12, fontWeight: '800', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 },
  inputWrapper: { height: 60, borderWidth: 1, borderRadius: 18, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, fontWeight: '600' },
  eyeBtn: { padding: 4 },
  
  loginBtn: { marginTop: 12, borderRadius: 20, shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 15, elevation: 8 },
  btnGradient: { height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  btnRow: { flexDirection: 'row', alignItems: 'center' },
  btnText: { color: '#FFF', fontSize: 18, fontWeight: '800' },

  forgotLink: { alignSelf: 'flex-end', marginBottom: 20, marginTop: -8 },
  forgotText: { fontSize: 14, fontWeight: '700' },

  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 40, paddingBottom: 20 },
  footerText: { fontSize: 15, fontWeight: '500' },
  link: { fontSize: 15, fontWeight: '800' }
});
