import React, { useContext, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Platform,
  Alert,
  Linking,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { ThemeContext } from "../context/ThemeContext";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

const { width } = Dimensions.get("window");

export default function BookDetailScreen({ route, navigation }) {
  const { book } = route.params;
  const { isDark } = useContext(ThemeContext);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);

  const palette = {
    bg: isDark ? "#0F172A" : "#F8FAFC",
    surface: isDark ? "#1E293B" : "#FFFFFF",
    text: isDark ? "#F8FAFC" : "#0F172A",
    muted: isDark ? "#94A3B8" : "#64748B",
    accent: "#3B82F6", // Unified Lawyer App Blue
    border: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,36,0.05)",
  };

  function safeFilename(book) {
    if (book?.pdfFilename) return book.pdfFilename;
    const base = book?.title?.replace(/[^a-z0-9_\-\.]/gi, "_").slice(0, 40) || `book-${book?._id}`;
    return `${base}.pdf`;
  }

  async function downloadAndOpen() {
    if (!book?.pdfUrl) {
      Alert.alert("No PDF", "This book has no PDF URL.");
      return;
    }
    try {
      setDownloading(true);
      setProgress(0);

      const filename = safeFilename(book);
      const fileUri = FileSystem.documentDirectory + filename;
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      
      if (fileInfo.exists) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) await Sharing.shareAsync(fileUri);
        else await Linking.openURL(book.pdfUrl);
        return;
      }

      const downloadResumable = FileSystem.createDownloadResumable(
        book.pdfUrl, 
        fileUri, 
        {}, 
        (p) => {
          const pct = p.totalBytesExpectedToWrite ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0;
          setProgress(pct);
        }
      );
      
      const result = await downloadResumable.downloadAsync();
      if (result?.uri) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) await Sharing.shareAsync(result.uri);
        else await Linking.openURL(book.pdfUrl);
      }
    } catch (err) {
      Alert.alert("Download error", "Unable to download this file.");
    } finally {
      setDownloading(false);
      setProgress(0);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} bounces={false}>
        {/* Header / Poster Area */}
        <View style={styles.headerImageContainer}>
          <Image source={{ uri: book.posterUrl }} style={styles.headerImage} />
          <LinearGradient
            colors={["transparent", "rgba(15, 23, 42, 0.4)", palette.bg]}
            style={styles.gradient}
          />
          
          <TouchableOpacity 
            style={styles.backBtn} 
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="chevron-back" size={24} color={isDark ? "#fff" : "#000"} />
          </TouchableOpacity>
        </View>

        {/* Content Area */}
        <View style={styles.mainInfo}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Legal Repository</Text>
          </View>
          
          <Text style={[styles.title, { color: palette.text }]}>{book.title}</Text>
          <Text style={[styles.author, { color: palette.accent }]}>by {book.author || "Anonymous"}</Text>
          
          <View style={[styles.divider, { backgroundColor: palette.border }]} />
          
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Resource Details</Text>
          <Text style={[styles.description, { color: palette.muted }]}>
            {book.description || "No description provided for this professional resource."}
          </Text>

          {/* Spacer for bottom bar */}
          <View style={{ height: 120 }} />
        </View>
      </ScrollView>

      {/* Floating Action Bar */}
      <View style={[styles.bottomBar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
        <TouchableOpacity 
          style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
          onPress={downloadAndOpen}
          disabled={downloading}
        >
          {downloading ? (
            <View style={styles.btnRow}>
              <ActivityIndicator size="small" color="#fff" />
              <Text style={styles.btnText}>Downloading {Math.round(progress * 100)}%</Text>
            </View>
          ) : (
            <View style={styles.btnRow}>
              <Ionicons name="download-outline" size={20} color="#fff" />
              <Text style={styles.btnText}>Quick Download</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  headerImageContainer: {
    width: width,
    height: width * 1.25,
    position: 'relative',
  },
  headerImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  gradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '65%',
  },
  backBtn: {
    position: 'absolute',
    top: 55,
    left: 20,
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
  mainInfo: {
    paddingHorizontal: 24,
    marginTop: -50,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 16,
  },
  badgeText: {
    color: '#3B82F6',
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 38,
  },
  author: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 8,
  },
  divider: {
    height: 1.5,
    width: '100%',
    marginVertical: 28,
    opacity: 0.5,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 14,
  },
  description: {
    fontSize: 16,
    lineHeight: 26,
    fontWeight: '500',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: Platform.OS === 'ios' ? 44 : 26,
    flexDirection: 'row',
    gap: 14,
    borderTopWidth: 1.5,
  },
  primaryBtn: {
    flex: 1,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: "#3B82F6",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 10,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  btnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
  },
  secondaryBtn: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  }
});
