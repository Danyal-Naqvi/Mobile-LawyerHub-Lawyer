// lawyer_app/screens/ForgotPasswordScreen.js
import React, { useState, useRef, useEffect, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as Animatable from "react-native-animatable";
import { Ionicons } from "@expo/vector-icons";
import { ThemeContext } from "../context/ThemeContext";
import { API_ORIGIN } from "../utils/config";

const { width } = Dimensions.get("window");
const STEPS = { EMAIL: 1, OTP: 2, PASSWORD: 3 };
const OTP_EXPIRY_SECONDS = 15 * 60;

export default function ForgotPasswordScreen({ navigation }) {
  const { isDark } = useContext(ThemeContext) || { isDark: false };
  const cardRef = useRef(null);

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.85)';
  const border = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)';
  const inputBg = isDark ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.03)';
  const bgGradient = isDark ? ["#0F172A", "#0C4A6E", "#020617"] : ["#F0F9FF", "#E0F2FE", "#F8FAFC"];
  const accent = "#3B82F6";

  const [step, setStep] = useState(STEPS.EMAIL);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [secondsLeft, setSecondsLeft] = useState(OTP_EXPIRY_SECONDS);
  const [canResend, setCanResend] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (step === STEPS.OTP) {
      setSecondsLeft(OTP_EXPIRY_SECONDS);
      setCanResend(false);
      timerRef.current = setInterval(() => {
        setSecondsLeft(prev => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            setCanResend(true);
            return 0;
          }
          if (prev === OTP_EXPIRY_SECONDS - 60) setCanResend(true);
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [step]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const showError = (msg) => {
    setError(msg);
    setSuccess("");
    cardRef.current?.shake?.(600);
  };

  // ── Step 1 ─────────────────────────────────────────────────────────────────
  const handleSendOTP = async () => {
    if (!email.trim()) return showError("Please enter your email address.");
    setLoading(true); setError("");
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.message || "Failed to send reset code.");
      setSuccess("A 6-digit code was sent to your email.");
      setStep(STEPS.OTP);
    } catch {
      showError("Unable to connect. Check your internet connection.");
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2 ─────────────────────────────────────────────────────────────────
  const handleVerifyOTP = async () => {
    if (otp.trim().length !== 6) return showError("Please enter the 6-digit code.");
    setLoading(true); setError("");
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/verify-reset-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), otp: otp.trim() }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.message || "Invalid code.");
      clearInterval(timerRef.current);
      setSuccess("Code verified! Set your new password below.");
      setStep(STEPS.PASSWORD);
    } catch {
      showError("Unable to connect. Check your internet connection.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setCanResend(false);
    setOtp("");
    await handleSendOTP();
  };

  // ── Step 3 ─────────────────────────────────────────────────────────────────
  const handleResetPassword = async () => {
    if (newPassword.length < 6) return showError("Password must be at least 6 characters.");
    if (newPassword !== confirmPassword) return showError("Passwords do not match.");
    setLoading(true); setError("");
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), newPassword }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.message || "Reset failed.");
      Alert.alert(
        "✅ Password Reset",
        "Your password has been reset successfully. Please log in with your new password.",
        [{ text: "Login", onPress: () => navigation.replace("Login") }]
      );
    } catch {
      showError("Unable to connect. Check your internet connection.");
    } finally {
      setLoading(false);
    }
  };

  const stepMeta = {
    [STEPS.EMAIL]: { icon: "mail-outline", title: "Forgot Password?", sub: "Enter your professional email to receive a reset code." },
    [STEPS.OTP]: { icon: "shield-checkmark-outline", title: "Verify Code", sub: `We sent a 6-digit code to ${email}` },
    [STEPS.PASSWORD]: { icon: "lock-closed-outline", title: "New Password", sub: "Set a strong new password for your lawyer account." },
  };

  const current = stepMeta[step];

  return (
    <View style={styles.root}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} transparent backgroundColor="transparent" />
      <LinearGradient colors={bgGradient} style={StyleSheet.absoluteFill} />

      <SafeAreaView style={styles.root}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

            {/* Back */}
            <TouchableOpacity
              onPress={() => step === STEPS.EMAIL ? navigation.goBack() : setStep(s => s - 1)}
              style={styles.backBtn}
            >
              <Ionicons name="arrow-back" size={22} color={accent} />
              <Text style={[styles.backText, { color: accent }]}>Back</Text>
            </TouchableOpacity>

            {/* Header */}
            <Animatable.View animation="fadeInDown" duration={900} style={styles.header}>
              <LinearGradient colors={["#3B82F6", "#2563EB"]} style={styles.logoWrap}>
                <Ionicons name={current.icon} size={32} color="#FFF" />
              </LinearGradient>
              <Text style={[styles.appTitle, { color: textColor }]}>Lawyer Portal</Text>

              {/* Step dots */}
              <View style={styles.stepRow}>
                {[1, 2, 3].map(n => (
                  <Animatable.View
                    key={n}
                    animation={step === n ? "pulse" : undefined}
                    iterationCount="infinite"
                    style={[styles.stepDot, { backgroundColor: step >= n ? accent : border }, step === n && styles.stepDotCurrent]}
                  />
                ))}
              </View>
            </Animatable.View>

            {/* Card */}
            <Animatable.View
              ref={cardRef}
              animation="fadeInUp"
              delay={600}
              style={[styles.glassCard, { backgroundColor: surface, borderColor: border }]}
            >
              <Text style={[styles.title, { color: textColor }]}>{current.title}</Text>
              <Text style={[styles.sub, { color: muted }]}>{current.sub}</Text>

              {!!error && (
                <Animatable.View animation="shake" style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color="#EF4444" />
                  <Text style={styles.errorText}>{error}</Text>
                </Animatable.View>
              )}
              {!!success && !error && (
                <View style={styles.successBox}>
                  <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                  <Text style={styles.successText}>{success}</Text>
                </View>
              )}

              {/* ── Step 1 ── */}
              {step === STEPS.EMAIL && (
                <View>
                  <View style={[styles.formGroup]}>
                    <Text style={[styles.label, { color: muted }]}>Professional Email</Text>
                    <View style={[styles.inputWrapper, { backgroundColor: inputBg, borderColor: border }]}>
                      <Ionicons name="mail-outline" size={20} color={accent} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: textColor }]}
                        placeholder="attorney@lawyerhub.com"
                        placeholderTextColor={muted}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        value={email}
                        onChangeText={setEmail}
                      />
                    </View>
                  </View>
                  <TouchableOpacity style={styles.btn} activeOpacity={0.9} onPress={handleSendOTP} disabled={loading}>
                    <LinearGradient colors={["#3B82F6", "#1D4ED8"]} style={styles.btnGradient}>
                      {loading ? <ActivityIndicator color="#FFF" /> : (
                        <View style={styles.btnRow}>
                          <Text style={styles.btnText}>Send Reset Code</Text>
                          <Ionicons name="send" size={16} color="#FFF" style={{ marginLeft: 8 }} />
                        </View>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Step 2 ── */}
              {step === STEPS.OTP && (
                <View>
                  <View style={[styles.timerRow]}>
                    <Ionicons name="time-outline" size={16} color={secondsLeft < 60 ? "#EF4444" : accent} />
                    <Text style={[styles.timerText, { color: secondsLeft < 60 ? "#EF4444" : accent }]}>
                      Expires in {formatTime(secondsLeft)}
                    </Text>
                  </View>
                  <View style={styles.formGroup}>
                    <Text style={[styles.label, { color: muted }]}>6-Digit Code</Text>
                    <View style={[styles.inputWrapper, { backgroundColor: inputBg, borderColor: border }]}>
                      <Ionicons name="keypad-outline" size={20} color={accent} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: textColor, letterSpacing: 8, fontSize: 22, fontWeight: "800" }]}
                        placeholder="000000"
                        placeholderTextColor={muted}
                        keyboardType="number-pad"
                        maxLength={6}
                        value={otp}
                        onChangeText={setOtp}
                      />
                    </View>
                  </View>
                  {canResend && (
                    <TouchableOpacity onPress={handleResend} style={styles.resendBtn}>
                      <Text style={[styles.resendText, { color: muted }]}>
                        Didn't receive it?{" "}
                        <Text style={[styles.resendLink, { color: accent }]}>Resend Code</Text>
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.btn} activeOpacity={0.9} onPress={handleVerifyOTP} disabled={loading}>
                    <LinearGradient colors={["#3B82F6", "#1D4ED8"]} style={styles.btnGradient}>
                      {loading ? <ActivityIndicator color="#FFF" /> : (
                        <View style={styles.btnRow}>
                          <Text style={styles.btnText}>Verify Code</Text>
                          <Ionicons name="checkmark" size={18} color="#FFF" style={{ marginLeft: 8 }} />
                        </View>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Step 3 ── */}
              {step === STEPS.PASSWORD && (
                <View>
                  <View style={styles.formGroup}>
                    <Text style={[styles.label, { color: muted }]}>New Password</Text>
                    <View style={[styles.inputWrapper, { backgroundColor: inputBg, borderColor: border }]}>
                      <Ionicons name="lock-closed-outline" size={20} color={accent} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: textColor }]}
                        placeholder="••••••••"
                        placeholderTextColor={muted}
                        secureTextEntry={!showNewPass}
                        autoCapitalize="none"
                        value={newPassword}
                        onChangeText={setNewPassword}
                      />
                      <TouchableOpacity onPress={() => setShowNewPass(p => !p)} style={styles.eyeBtn}>
                        <Ionicons name={showNewPass ? "eye-off-outline" : "eye-outline"} size={20} color={muted} />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.formGroup}>
                    <Text style={[styles.label, { color: muted }]}>Confirm Password</Text>
                    <View style={[styles.inputWrapper, { backgroundColor: inputBg, borderColor: border }]}>
                      <Ionicons name="lock-open-outline" size={20} color={accent} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: textColor }]}
                        placeholder="••••••••"
                        placeholderTextColor={muted}
                        secureTextEntry={!showConfirmPass}
                        autoCapitalize="none"
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                      />
                      <TouchableOpacity onPress={() => setShowConfirmPass(p => !p)} style={styles.eyeBtn}>
                        <Ionicons name={showConfirmPass ? "eye-off-outline" : "eye-outline"} size={20} color={muted} />
                      </TouchableOpacity>
                    </View>
                  </View>
                  {confirmPassword.length > 0 && (
                    <View style={[styles.matchRow, { borderColor: newPassword === confirmPassword ? "#10B981" : "#EF4444" }]}>
                      <Ionicons
                        name={newPassword === confirmPassword ? "checkmark-circle" : "close-circle"}
                        size={16}
                        color={newPassword === confirmPassword ? "#10B981" : "#EF4444"}
                      />
                      <Text style={{ color: newPassword === confirmPassword ? "#10B981" : "#EF4444", fontSize: 13, marginLeft: 6, fontWeight: "600" }}>
                        {newPassword === confirmPassword ? "Passwords match" : "Passwords do not match"}
                      </Text>
                    </View>
                  )}
                  <TouchableOpacity style={styles.btn} activeOpacity={0.9} onPress={handleResetPassword} disabled={loading}>
                    <LinearGradient colors={["#3B82F6", "#1D4ED8"]} style={styles.btnGradient}>
                      {loading ? <ActivityIndicator color="#FFF" /> : (
                        <View style={styles.btnRow}>
                          <Text style={styles.btnText}>Reset Password</Text>
                          <Ionicons name="checkmark-done" size={18} color="#FFF" style={{ marginLeft: 8 }} />
                        </View>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              )}
            </Animatable.View>

          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, padding: 24, paddingTop: 20 },

  backBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 20 },
  backText: { fontSize: 15, fontWeight: "700" },

  header: { alignItems: "center", marginBottom: 32 },
  logoWrap: {
    width: 80, height: 80, borderRadius: 28, alignItems: "center", justifyContent: "center",
    marginBottom: 16, shadowColor: "#3B82F6", shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4, shadowRadius: 15, elevation: 12,
  },
  appTitle: { fontSize: 26, fontWeight: "900", marginBottom: 16, letterSpacing: -0.5 },

  stepRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  stepDot: { width: 10, height: 10, borderRadius: 5 },
  stepDotCurrent: { width: 28, borderRadius: 5 },

  glassCard: {
    padding: 28, borderRadius: 32, borderWidth: 1,
    shadowColor: "#000", shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.12, shadowRadius: 30, elevation: 10,
  },
  title: { fontSize: 24, fontWeight: "800", marginBottom: 8, textAlign: "center" },
  sub: { fontSize: 14, textAlign: "center", lineHeight: 20, marginBottom: 24 },

  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(239,68,68,0.1)", borderRadius: 14,
    padding: 12, marginBottom: 16, borderLeftWidth: 3, borderLeftColor: "#EF4444",
  },
  errorText: { color: "#EF4444", fontSize: 13, fontWeight: "600", flex: 1 },

  successBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(16,185,129,0.1)", borderRadius: 14,
    padding: 12, marginBottom: 16, borderLeftWidth: 3, borderLeftColor: "#10B981",
  },
  successText: { color: "#10B981", fontSize: 13, fontWeight: "600", flex: 1 },

  formGroup: { marginBottom: 20 },
  label: { fontSize: 12, fontWeight: "800", marginBottom: 10, textTransform: "uppercase", letterSpacing: 1 },
  inputWrapper: { height: 60, borderWidth: 1, borderRadius: 18, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, fontWeight: "600" },
  eyeBtn: { padding: 4 },

  timerRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 16 },
  timerText: { fontSize: 14, fontWeight: "700" },

  resendBtn: { alignItems: "center", marginBottom: 8 },
  resendText: { fontSize: 14 },
  resendLink: { fontWeight: "800" },

  btn: {
    marginTop: 8, borderRadius: 20,
    shadowColor: "#3B82F6", shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3, shadowRadius: 15, elevation: 8,
  },
  btnGradient: { height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  btnRow: { flexDirection: "row", alignItems: "center" },
  btnText: { color: "#FFF", fontSize: 18, fontWeight: "800" },

  matchRow: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1, borderRadius: 10, padding: 8, marginBottom: 8,
  },
});
