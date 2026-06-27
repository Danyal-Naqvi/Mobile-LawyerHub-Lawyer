import React, { useState, useEffect, useContext, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Animated,
  Platform,
  RefreshControl,
  ScrollView,
  Alert,
  TextInput,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { ThemeContext } from "../context/ThemeContext";

// ── Category Config ─────────────────────────────────────────────────────────
const CATEGORIES = [
  { label: "All",                        icon: "library-outline",         color: "#3B82F6" },
  { label: "Criminal Law",               icon: "shield-outline",          color: "#dc2626" },
  { label: "Family Law",                 icon: "heart-outline",           color: "#db2777" },
  { label: "Civil Law",                  icon: "scale-outline",           color: "#7c3aed" },
  { label: "Constitutional Law",         icon: "flag-outline",            color: "#1d4ed8" },
  { label: "Corporate & Business Law",   icon: "briefcase-outline",       color: "#0891b2" },
  { label: "Contract Law",               icon: "document-text-outline",   color: "#059669" },
  { label: "Property & Real Estate Law", icon: "home-outline",            color: "#d97706" },
  { label: "Intellectual Property Law",  icon: "bulb-outline",            color: "#8b5cf6" },
  { label: "Labor & Employment Law",     icon: "people-outline",          color: "#0369a1" },
  { label: "Immigration Law",            icon: "airplane-outline",        color: "#0d9488" },
  { label: "Tax Law",                    icon: "calculator-outline",      color: "#9333ea" },
  { label: "Environmental Law",          icon: "leaf-outline",            color: "#16a34a" },
  { label: "Administrative Law",         icon: "business-outline",        color: "#92400e" },
  { label: "International Law",          icon: "globe-outline",           color: "#1e40af" },
  { label: "Tort Law",                   icon: "alert-circle-outline",    color: "#be123c" },
  { label: "Banking & Finance Law",      icon: "card-outline",            color: "#0e7490" },
  { label: "Consumer Protection Law",    icon: "storefront-outline",      color: "#15803d" },
  { label: "Human Rights Law",           icon: "hand-left-outline",       color: "#c2410c" },
  { label: "Cyber & Technology Law",     icon: "laptop-outline",          color: "#6d28d9" },
  { label: "Medical & Health Law",       icon: "medkit-outline",          color: "#0f766e" },
  { label: "Insurance Law",              icon: "umbrella-outline",        color: "#b45309" },
  { label: "Maritime Law",               icon: "boat-outline",            color: "#1d4ed8" },
  { label: "Islamic / Sharia Law",       icon: "moon-outline",            color: "#166534" },
  { label: "Evidence & Procedure",       icon: "search-outline",          color: "#7e22ce" },
  { label: "General / Reference",        icon: "book-outline",            color: "#64748b" },
];

const getCategoryConfig = (label) =>
  CATEGORIES.find((c) => c.label === label) || CATEGORIES[CATEGORIES.length - 1];

// ── Component ────────────────────────────────────────────────────────────────
export default function BooksScreen({ navigation }) {
  const { isDark } = useContext(ThemeContext);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const introAnim = useRef(new Animated.Value(0)).current;
  const chipAnim = useRef(new Animated.Value(0)).current;

  const P = useMemo(
    () => ({
      bg: isDark ? ["#0F172A", "#020617"] : ["#F1F5F9", "#E2E8F0"],
      card: isDark ? "#1E293B" : "#FFFFFF",
      cardBorder: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)",
      surface: isDark ? "#273348" : "#F1F5F9",
      text: isDark ? "#F8FAFC" : "#0F172A",
      sub: isDark ? "#94A3B8" : "#64748B",
      accent: "#3B82F6",
      inputBg: isDark ? "#1E293B" : "#FFFFFF",
      inputBorder: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.1)",
    }),
    [isDark]
  );

  const baseUrl =
    Platform.OS === "android"
      ? `${process.env.EXPO_PUBLIC_API_ORIGIN || "http://192.168.100.50:4000"}`
      : "http://localhost:4000";
  const API = `${baseUrl}/api/books`;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(introAnim, { toValue: 1, useNativeDriver: true, friction: 7, tension: 40 }),
      Animated.timing(chipAnim, { toValue: 1, useNativeDriver: true, duration: 400, delay: 100 }),
    ]).start();
  }, []);

  useEffect(() => {
    fetchBooks();
  }, [selectedCategory]);

  async function fetchBooks() {
    try {
      setLoading(true);
      const url =
        selectedCategory === "All"
          ? API
          : `${API}?category=${encodeURIComponent(selectedCategory)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Server responded " + res.status);
      const data = await res.json();
      setBooks(Array.isArray(data) ? data : []);
    } catch {
      Alert.alert("Fetch error", "Could not load books.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchBooks();
  }, [selectedCategory]);

  const filteredBooks = useMemo(() => {
    if (!searchQuery.trim()) return books;
    const q = searchQuery.toLowerCase();
    return books.filter(
      (b) =>
        b.title?.toLowerCase().includes(q) ||
        b.author?.toLowerCase().includes(q)
    );
  }, [books, searchQuery]);

  // ── Category Chip ─────────────────────────────────────────────────────────
  const CategoryChip = useCallback(
    ({ item, index }) => {
      const isActive = selectedCategory === item.label;
      return (
        <Animated.View
          style={{
            opacity: chipAnim,
            transform: [
              {
                translateX: chipAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [30 + index * 6, 0],
                }),
              },
            ],
          }}
        >
          <TouchableOpacity
            onPress={() => setSelectedCategory(item.label)}
            activeOpacity={0.75}
            style={[
              styles.chip,
              isActive
                ? {
                    backgroundColor: item.color,
                    borderColor: item.color,
                    shadowColor: item.color,
                    shadowOpacity: 0.45,
                    shadowRadius: 10,
                    shadowOffset: { width: 0, height: 4 },
                    elevation: 6,
                  }
                : {
                    backgroundColor: P.card,
                    borderColor: P.cardBorder,
                  },
            ]}
          >
            <View
              style={[
                styles.chipIconWrap,
                {
                  backgroundColor: isActive
                    ? "rgba(255,255,255,0.2)"
                    : item.color + "18",
                },
              ]}
            >
              <Ionicons
                name={item.icon}
                size={13}
                color={isActive ? "#fff" : item.color}
              />
            </View>
            <Text
              style={[styles.chipText, { color: isActive ? "#fff" : P.sub }]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      );
    },
    [selectedCategory, P]
  );

  // ── Book Card ─────────────────────────────────────────────────────────────
  const renderBook = useCallback(
    ({ item, index }) => {
      const cfg = getCategoryConfig(item.category);
      return (
        <Animated.View
          style={{
            opacity: introAnim,
            transform: [
              {
                translateY: introAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [30 + index * 5, 0],
                }),
              },
            ],
          }}
        >
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => navigation.navigate("BookDetail", { book: item })}
            style={[styles.card, { backgroundColor: P.card, borderColor: P.cardBorder }]}
          >
            {/* Left accent bar */}
            <View style={[styles.cardAccent, { backgroundColor: cfg.color }]} />

            {/* Poster */}
            {item.posterUrl ? (
              <Image source={{ uri: item.posterUrl }} style={styles.poster} />
            ) : (
              <View style={[styles.posterPlaceholder, { backgroundColor: cfg.color + "18" }]}>
                <Ionicons name={cfg.icon} size={26} color={cfg.color} />
              </View>
            )}

            {/* Info */}
            <View style={styles.cardBody}>
              <Text style={[styles.cardTitle, { color: P.text }]} numberOfLines={2}>
                {item.title}
              </Text>
              {item.author ? (
                <Text style={[styles.cardAuthor, { color: P.sub }]} numberOfLines={1}>
                  {item.author}
                </Text>
              ) : null}

              {/* Category Badge */}
              <View
                style={[styles.badge, { backgroundColor: cfg.color + "18", borderColor: cfg.color + "30" }]}
              >
                <Ionicons name={cfg.icon} size={11} color={cfg.color} />
                <Text style={[styles.badgeText, { color: cfg.color }]} numberOfLines={1}>
                  {item.category || "General / Reference"}
                </Text>
              </View>
            </View>

            {/* Arrow */}
            <View style={[styles.arrowWrap, { backgroundColor: P.surface }]}>
              <Ionicons name="chevron-forward" size={16} color={P.sub} />
            </View>
          </TouchableOpacity>
        </Animated.View>
      );
    },
    [P, introAnim]
  );

  const activeCfg = getCategoryConfig(selectedCategory);

  return (
    <View style={styles.safe}>
      <LinearGradient
        colors={P.bg}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.3, y: 1 }}
      />
      <SafeAreaView style={{ flex: 1 }}>
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <Animated.View
          style={{
            opacity: introAnim,
            transform: [{ translateY: introAnim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
          }}
        >
          <View style={styles.header}>
            <View>
              <Text style={[styles.headerTitle, { color: P.text }]}>Book Store</Text>
              <Text style={[styles.headerSub, { color: P.sub }]}>Legal research materials</Text>
            </View>
            <View style={[styles.headerBadge, { backgroundColor: P.accent + "18" }]}>
              <Ionicons name="library-outline" size={18} color={P.accent} />
            </View>
          </View>

          {/* Search Bar */}
          <View style={[styles.searchWrap, { backgroundColor: P.inputBg, borderColor: P.inputBorder }]}>
            <Ionicons name="search-outline" size={17} color={P.sub} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: P.text }]}
              placeholder="Search title or author..."
              placeholderTextColor={P.sub}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={17} color={P.sub} />
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>

        {/* ── Category Chips ───────────────────────────────────────────────── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.chipContainer}
        >
          {CATEGORIES.map((item, index) => (
            <CategoryChip key={item.label} item={item} index={index} />
          ))}
        </ScrollView>

        {/* Active category label */}
        {selectedCategory !== "All" && (
          <View style={styles.activeRow}>
            <View style={[styles.activeDot, { backgroundColor: activeCfg.color }]} />
            <Text style={[styles.activeLabel, { color: P.sub }]}>
              Showing:{" "}
              <Text style={{ color: activeCfg.color, fontWeight: "800" }}>{selectedCategory}</Text>
            </Text>
            <TouchableOpacity
              onPress={() => setSelectedCategory("All")}
              style={[styles.clearBtn, { borderColor: P.cardBorder }]}
            >
              <Ionicons name="close" size={12} color={P.sub} />
              <Text style={[styles.clearText, { color: P.sub }]}>Clear</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Book List ────────────────────────────────────────────────────── */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={P.accent} />
            <Text style={[styles.loadingText, { color: P.sub }]}>Loading books...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredBooks}
            keyExtractor={(item) => item._id}
            renderItem={renderBook}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={P.accent} />
            }
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.empty}>
                <View style={[styles.emptyIcon, { backgroundColor: P.surface }]}>
                  <Ionicons name="book-outline" size={40} color={P.sub} />
                </View>
                <Text style={[styles.emptyTitle, { color: P.text }]}>No books found</Text>
                <Text style={[styles.emptySub, { color: P.sub }]}>
                  {searchQuery
                    ? `No results for "${searchQuery}"`
                    : `No books in "${selectedCategory}" yet`}
                </Text>
                {selectedCategory !== "All" && (
                  <TouchableOpacity
                    onPress={() => setSelectedCategory("All")}
                    style={[styles.emptyBtn, { backgroundColor: P.accent }]}
                  >
                    <Text style={styles.emptyBtnText}>View All Books</Text>
                  </TouchableOpacity>
                )}
              </View>
            }
          />
        )}
      </SafeAreaView>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: { flex: 1 },

  header: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 4 : 16,
    paddingBottom: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: { fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  headerSub: { fontSize: 13, marginTop: 2, fontWeight: "500" },
  headerBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    padding: 0,
  },

  chipContainer: { flexGrow: 0, marginTop: 14 },
  chipRow: {
    paddingHorizontal: 16,
    paddingBottom: 4,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 1.5,
    marginRight: 6,
    gap: 6,
  },
  chipIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "700",
    maxWidth: 130,
  },

  activeRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 6,
  },
  activeDot: { width: 7, height: 7, borderRadius: 4 },
  activeLabel: { fontSize: 12.5, flex: 1, fontWeight: "600" },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  clearText: { fontSize: 11, fontWeight: "700" },

  listContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120 },

  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: "hidden",
    paddingRight: 12,
  },
  cardAccent: { width: 4, alignSelf: "stretch" },
  poster: {
    width: 68,
    height: 90,
    marginLeft: 10,
    marginVertical: 10,
    borderRadius: 12,
    backgroundColor: "#ddd",
  },
  posterPlaceholder: {
    width: 68,
    height: 90,
    marginLeft: 10,
    marginVertical: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: { flex: 1, paddingHorizontal: 12, paddingVertical: 10 },
  cardTitle: { fontSize: 14.5, fontWeight: "800", lineHeight: 20, letterSpacing: -0.2 },
  cardAuthor: { fontSize: 12, marginTop: 3, fontWeight: "500" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
  },
  badgeText: { fontSize: 10.5, fontWeight: "800" },
  arrowWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 10, fontSize: 13, fontWeight: "600" },
  empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 32 },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", marginBottom: 6 },
  emptySub: { fontSize: 13, fontWeight: "500", textAlign: "center", lineHeight: 20 },
  emptyBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 20,
  },
  emptyBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
});
