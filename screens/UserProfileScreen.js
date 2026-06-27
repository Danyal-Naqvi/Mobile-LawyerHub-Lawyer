import React, { useContext, useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  ActivityIndicator,
  Platform,
  Animated,
  StatusBar
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { ThemeContext } from "../context/ThemeContext";
import { AuthContext } from "../context/AuthContext";
import { API_ORIGIN } from "../utils/config";

const { height, width } = Dimensions.get("window");

export default function UserProfileScreen({ route, navigation }) {
  const { userId } = route.params;
  const { isDark } = useContext(ThemeContext);
  const { token } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const scrollY = React.useRef(new Animated.Value(0)).current;

  const tc = isDark ? "#F8FAFC" : "#0F172A";
  const mt = isDark ? "#94A3B8" : "#64748B";
  const sf = isDark ? "#1E293B" : "#FFFFFF";
  const bd = isDark ? "#334155" : "#E2E8F0";
  const bg = isDark ? "#0F172A" : "#F8FAFC";
  const ac = "#3B82F6";

  const fetchUserDetails = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch(`${API_ORIGIN}/api/public-users/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await resp.json();
      if (json.success) {
        setUser(json.data);
      }
    } catch (err) {
      console.warn("fetchUserDetails error", err);
    } finally {
      setLoading(false);
    }
  }, [userId, token]);

  useEffect(() => {
    fetchUserDetails();
  }, [fetchUserDetails]);

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: bg }]}>
        <ActivityIndicator size="large" color={ac} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={[styles.loading, { backgroundColor: bg }]}>
        <Text style={{ color: tc }}>User not found</Text>
      </View>
    );
  }

  const avatarUrl = user.photoUrl 
    ? (user.photoUrl.startsWith('http') ? user.photoUrl : `${API_ORIGIN}/${user.photoUrl.replace(/^\/+/, '')}`)
    : null;

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      
      {/* Floating Image Header */}
      <Animated.View style={[styles.hero, {
        height: height * 0.5,
        transform: [{
          translateY: scrollY.interpolate({
            inputRange: [-height * 0.5, 0, height * 0.5],
            outputRange: [height * 0.25, 0, -height * 0.2],
            extrapolate: 'clamp'
          })
        }, {
          scale: scrollY.interpolate({
            inputRange: [-height * 0.5, 0],
            outputRange: [2, 1],
            extrapolate: 'clamp'
          })
        }]
      }]}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={StyleSheet.absoluteFill}>
            <View style={styles.fallAv}>
              <Text style={styles.fallAvTxt}>{user.fullName?.charAt(0).toUpperCase()}</Text>
            </View>
          </LinearGradient>
        )}
        <LinearGradient colors={['rgba(0,0,0,0.3)', 'transparent', 'rgba(0,0,0,0.5)']} style={StyleSheet.absoluteFill} />
      </Animated.View>

      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingTop: height * 0.4 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { backgroundColor: sf, borderTopLeftRadius: 36, borderTopRightRadius: 36, marginTop: -20 }]}>
          <View style={styles.handle} />
          
          <View style={styles.headerInfo}>
            <Text style={[styles.name, { color: tc }]}>{user.fullName}</Text>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, { backgroundColor: ac + "15" }]}>
                <Text style={[styles.badgeTxt, { color: ac }]}>Client</Text>
              </View>
              <Text style={[styles.joined, { color: mt }]}>Joined {new Date(user.createdAt).toLocaleDateString()}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: tc }]}>Contact Information</Text>
            
            <View style={[styles.infoCard, { backgroundColor: isDark ? "#0F172A" : "#F8FAFC", borderColor: bd }]}>
              <InfoItem icon="mail" label="Email Address" value={user.email} color="#3B82F6" tc={tc} mt={mt} />
              <View style={[styles.sep, { backgroundColor: bd }]} />
              <InfoItem icon="phone" label="Phone Number" value={user.phone || "Not provided"} color="#10B981" tc={tc} mt={mt} />
              <View style={[styles.sep, { backgroundColor: bd }]} />
              <InfoItem icon="map-pin" label="Office/Home Address" value={user.address || "Not provided"} color="#F59E0B" tc={tc} mt={mt} />
            </View>
          </View>

          <View style={{ height: 100 }} />
        </View>
      </Animated.ScrollView>

      {/* Back Button */}
      <TouchableOpacity 
        style={[styles.backBtn, { top: insets.top + 10 }]} 
        onPress={() => navigation.goBack()}
      >
        <Ionicons name="arrow-back" size={24} color="#FFF" />
      </TouchableOpacity>
    </View>
  );
}

function InfoItem({ icon, label, value, color, tc, mt }) {
  return (
    <View style={styles.infoItem}>
      <View style={[styles.iconWrap, { backgroundColor: color + "15" }]}>
        <Feather name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.infoLabel, { color: mt }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: tc }]}>{value}</Text>
      </View>
    </View>
  );
}



const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  hero: { position: "absolute", top: 0, left: 0, right: 0 },
  fallAv: { flex: 1, alignItems: "center", justifyContent: "center" },
  fallAvTxt: { fontSize: 80, fontWeight: "800", color: "#FFF" },
  
  backBtn: { position: "absolute", left: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center", zIndex: 100 },
  
  content: { flex: 1, paddingHorizontal: 20, paddingBottom: 40, minHeight: height * 0.6 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.1)", alignSelf: "center", marginTop: 12, marginBottom: 20 },
  
  headerInfo: { marginBottom: 25 },
  name: { fontSize: 28, fontWeight: "800", marginBottom: 6 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  badge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  badgeTxt: { fontSize: 12, fontWeight: "700" },
  joined: { fontSize: 13, fontWeight: "500" },

  section: { marginTop: 10 },
  sectionTitle: { fontSize: 18, fontWeight: "700", marginBottom: 15 },
  infoCard: { borderRadius: 24, padding: 20, borderWidth: 1 },
  infoItem: { flexDirection: "row", alignItems: "center", gap: 15 },
  iconWrap: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  infoLabel: { fontSize: 12, fontWeight: "600", marginBottom: 2, textTransform: "uppercase", letterSpacing: 0.5 },
  infoValue: { fontSize: 15, fontWeight: "700" },
  sep: { height: 1, marginVertical: 15, opacity: 0.5 }
});
