// screens/ChatScreen.js
import React, { useContext, useState, useRef, useEffect, useCallback } from "react";
import Markdown from 'react-native-markdown-display';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Pressable,
  StatusBar,
  Keyboard,
  LayoutAnimation,
  UIManager,
} from "react-native";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { ThemeContext } from "../context/ThemeContext";
import { AuthContext } from "../context/AuthContext";
const uuidv4 = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import { useNavigation } from "@react-navigation/native";
import * as Animatable from "react-native-animatable";

const { width } = Dimensions.get('window');
const API_BASE = `${process.env.EXPO_PUBLIC_API_ORIGIN || "http://192.168.100.50:4000"}`;
const CHATS_API = `${API_BASE}/api/lawyer-ai-chats`;

export default function ChatScreen() {
  const { isDark } = useContext(ThemeContext);
  const { token: authToken } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  // Premium Cinematic Palette
  const backgroundGradient = isDark ? ["#1E222D", "#11141E"] : ["#E6F0F9", "#CBDDF2"];
  const popAccent = "#3B82F6"; 
  const pillActiveGradient = ["#4E8DFF", "#2563EB"];
  const cardGradient = isDark ? ["rgba(42, 48, 66, 0.95)", "rgba(34, 39, 54, 0.95)"] : ["#FFFFFF", "#F8FAFC"];
  const textColor = isDark ? "#F8FAFC" : "#0F172A";
  const muted = isDark ? "#94A3B8" : "#475569";
  const border = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,36,0.08)";
  const drawerGradient = isDark ? ["#1E222D", "#11141E"] : ["#FFFFFF", "#F8FAFC"];

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState("legal_assistant");
  const flatRef = useRef(null);
  const typingAnim = useRef(new Animated.Value(0)).current;
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Enable LayoutAnimation for Android and track keyboard height
  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
    const onShow = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setKeyboardHeight(e.endCoordinates.height);
      }
    );
    const onHide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setKeyboardHeight(0);
      }
    );
    return () => { onShow.remove(); onHide.remove(); };
  }, []);

  // chats list / drawer
  const [chats, setChats] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentChatId, setCurrentChatId] = useState(null);
  const drawerX = useRef(new Animated.Value(-width * 0.8)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(typingAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(typingAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  useEffect(() => {
    Animated.spring(drawerX, {
      toValue: drawerOpen ? 0 : -width * 0.8,
      useNativeDriver: true,
      friction: 8,
      tension: 40
    }).start();
  }, [drawerOpen]);

  async function getToken() {
    try {
      // The lawyer app stores auth under 'lawyer_auth' key as JSON
      if (authToken) return authToken;
      const raw = await AsyncStorage.getItem('lawyer_auth');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed.token || null;
    } catch (e) { return null; }
  }

  const fetchChats = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`${CHATS_API}`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (res.ok) setChats(data.chats || []);
    } catch (e) {}
  }, []);

  useEffect(() => { fetchChats(); }, [fetchChats]);

  const loadChat = async (chatId) => {
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`${CHATS_API}/${chatId}`, { headers: { Authorization: `Bearer ${token}` }});
      const data = await res.json();
      if (!res.ok) {
        Alert.alert('Error', data.message || 'Could not load chat');
        return;
      }
      setCurrentChatId(chatId);
      const msgs = (data.chat.messages || []).map(m => ({
        id: String(m._id),
        role: m.role,
        text: m.text,
        time: m.createdAt
      }));
      setMessages(msgs.reverse());
      setDrawerOpen(false);
      setTimeout(() => safeScrollToBottom(), 250);
    } catch (e) {}
  };

  const safeScrollToBottom = () => {
    try {
      if (flatRef.current) flatRef.current.scrollToOffset({ offset: 0, animated: true });
    } catch (e) {}
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setInput('');
    const userMsg = { id: uuidv4(), role: 'user', text, time: new Date().toISOString() };
    setMessages(prev => [userMsg, ...prev]);

    const placeholderId = uuidv4();
    const placeholder = { id: placeholderId, role: 'bot', text: 'Thinking...', pending: true };
    setMessages(prev => [placeholder, ...prev]);

    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const url = currentChatId ? `${CHATS_API}/${currentChatId}/message` : `${CHATS_API}/new-message`;
      const body = { message: text, mode };

      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Server error');

      if (!currentChatId) {
        setCurrentChatId(data.chat._id);
        const msgs = (data.chat.messages || []).map(m => ({ id: String(m._id), role: m.role, text: m.text, time: m.createdAt }));
        setMessages(msgs.reverse());
      } else {
        const botReply = data.reply || 'No reply';
        setMessages(prev => prev.map(m => m.id === placeholderId ? { id: uuidv4(), role: 'bot', text: botReply, time: new Date().toISOString() } : m));
      }
      fetchChats();
    } catch (err) {
      setMessages(prev => prev.map(m => m.id === placeholderId ? { ...m, text: 'Error sending. Tap to retry.', error: true, pending: false } : m));
      Alert.alert('Error', err.message || 'Network error');
    } finally {
      setSending(false);
      setTimeout(() => safeScrollToBottom(), 250);
    }
  };

  const deleteChat = async (chatId) => {
    Alert.alert('Delete chat', 'Are you sure you want to delete this conversation?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            const token = await getToken();
            const res = await fetch(`${CHATS_API}/${chatId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` }});
            if (res.ok) {
              fetchChats();
              if (currentChatId === chatId) {
                setCurrentChatId(null);
                setMessages([]);
              }
            }
          } catch (e) {}
      }}
    ]);
  };

  const onMessageLongPress = (item) => {
    Alert.alert('Message Actions', undefined, [
      { text: 'Copy Text', onPress: () => Clipboard.setStringAsync(item.text) },
      { text: 'Cancel', style: 'cancel' }
    ]);
  };

  const renderBubble = ({ item }) => {
    const isUser = item.role === 'user';
    
    let displayText = item.text || "";
    if (!isUser) {
      displayText = displayText.replace(/\[QA_STATUS:[\s\S]*?\]/ig, "");
      displayText = displayText.replace(/-+\s*ANSWER\s*-+/ig, "");
      displayText = displayText.trim();
    }
    
    const botMarkdownStyles = {
      body: { color: textColor, fontSize: 15, lineHeight: 22 },
      paragraph: { marginTop: 0, marginBottom: 8 },
      heading1: { fontSize: 20, fontWeight: "bold", marginTop: 10, marginBottom: 5, color: textColor },
      heading2: { fontSize: 18, fontWeight: "bold", marginTop: 10, marginBottom: 5, color: textColor },
      heading3: { fontSize: 16, fontWeight: "bold", marginTop: 10, marginBottom: 5, color: textColor },
      heading4: { fontSize: 15, fontWeight: "bold", marginTop: 10, marginBottom: 5, color: textColor },
      link: { color: popAccent },
      strong: { fontWeight: "bold", color: textColor },
      blockquote: {
        backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)",
        borderLeftColor: popAccent,
        borderLeftWidth: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginBottom: 8,
        borderRadius: 4,
      },
      code_inline: {
        backgroundColor: isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.08)",
        color: textColor,
        borderRadius: 4,
      },
      fence: {
        backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)",
        color: textColor,
        borderRadius: 8,
        padding: 10,
        marginBottom: 8,
      }
    };

    const userMarkdownStyles = {
      body: { color: "#FFF", fontSize: 15, lineHeight: 21 },
      paragraph: { marginVertical: 0 }
    };

    return (
      <Animatable.View animation={isUser ? "fadeInRight" : "fadeInLeft"} duration={400} delay={50}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => onMessageLongPress(item)}
          style={[styles.msgRow, isUser ? styles.msgRowRight : styles.msgRowLeft]}
        >
          <View style={[styles.bubbleWrapper, isUser ? styles.userBubbleWrapper : styles.botBubbleWrapper]}>
            {isUser ? (
              <LinearGradient colors={pillActiveGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.msgBubble}>
                <Markdown style={userMarkdownStyles}>{displayText}</Markdown>
              </LinearGradient>
            ) : (
              <View style={[styles.msgBubble, styles.botBubble, { backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "#FFF", borderColor: border }]}>
                <Markdown style={botMarkdownStyles}>{displayText}</Markdown>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Animatable.View>
    );
  };

  const chatTitleFallback = (chat) => {
    if (chat.title && chat.title !== 'New chat') return chat.title;
    const lastMsg = chat.messages?.[chat.messages.length - 1]?.text;
    return lastMsg ? lastMsg.split(' ').slice(0, 4).join(' ') + '...' : 'New Conversation';
  };

  return (
    <LinearGradient colors={backgroundGradient} style={styles.fullScreen}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
      
      <Animatable.View animation="pulse" iterationCount="infinite" duration={8000} style={[styles.blob, styles.blobOne]} />
      <Animatable.View animation="pulse" iterationCount="infinite" duration={6000} style={[styles.blob, styles.blobTwo]} />

      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={{ flex: 1 }}>
          
          <Animatable.View animation="fadeInDown" style={[styles.header, { borderBottomColor: border }]}>
            <View style={styles.headerLeft}>
              <TouchableOpacity onPress={() => navigation.navigate('Dashboard')} style={styles.headerBtn}>
                <View style={[styles.iconCircle, { backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)" }]}>
                  <Ionicons name="chevron-back" size={24} color={textColor} />
                </View>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.headerBtn}>
                <View style={[styles.iconCircle, { backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)" }]}>
                  <Ionicons name="menu-outline" size={24} color={textColor} />
                </View>
              </TouchableOpacity>
            </View>
            
            <View style={styles.headerInfo}>
              <Text style={[styles.headerTitle, { color: textColor }]}>AI Assistant</Text>
              <View style={styles.statusBadge}>
                <View style={styles.onlineDot} />
                <Text style={[styles.statusText, { color: muted }]}>Online</Text>
              </View>
            </View>

            <TouchableOpacity onPress={() => { setCurrentChatId(null); setMessages([]); }} style={styles.headerBtn}>
               <LinearGradient colors={pillActiveGradient} style={styles.newChatGradient}>
                 <Ionicons name="add" size={22} color="#FFF" />
               </LinearGradient>
            </TouchableOpacity>
          </Animatable.View>

          <View style={styles.modeSelector}>
             <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.modeSelectorContent}
                data={[
                   { id: 'legal_assistant', label: 'Legal Assistant' },
                   { id: 'general', label: 'General Chat' },
                   { id: 'document_filling', label: 'Document Filling' }
                ]}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => {
                   const isActive = mode === item.id;
                   return (
                      <TouchableOpacity
                         onPress={() => setMode(item.id)}
                         style={[
                            styles.modeBtn,
                            { 
                               backgroundColor: isActive 
                                  ? (isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.08)")
                                  : "transparent",
                               borderColor: isActive ? popAccent : border,
                            }
                         ]}
                      >
                         <Text style={[
                            styles.modeBtnText, 
                            { color: isActive ? textColor : muted, fontWeight: isActive ? "700" : "500" }
                         ]}>
                            {item.label}
                         </Text>
                      </TouchableOpacity>
                   );
                }}
             />
          </View>

          <View style={styles.chatArea}>
            <FlatList
              ref={flatRef}
              data={messages}
              keyExtractor={(it) => it.id}
              renderItem={renderBubble}
              contentContainerStyle={styles.listContent}
              inverted
              showsVerticalScrollIndicator={false}
            />
            {messages.length === 0 && (
              <View style={styles.centeredPlaceholder}>
                <Animatable.View animation="zoomIn" style={styles.emptyIconWrap}>
                  <Ionicons name="chatbubble-ellipses-outline" size={60} color={popAccent} />
                </Animatable.View>
                <Text style={[styles.emptyTitle, { color: textColor }]}>How can I help you?</Text>
                <Text style={[styles.emptySub, { color: muted }]}>Ask any legal question to get instant smart guidance.</Text>
              </View>
            )}
          </View>

          {/* Removed double thinking indicator */}

          <Animatable.View animation="fadeInUp" style={[styles.inputContainer, { borderTopColor: border, paddingBottom: keyboardHeight > 0 ? keyboardHeight + (Platform.OS === 'android' ? 10 : 0) : Math.max(insets.bottom, 16) }]}>
            <View style={[styles.inputBox, { backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.02)", borderColor: border }]}>
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder="Type your message..."
                placeholderTextColor={muted}
                style={[styles.inputField, { color: textColor }]}
                multiline
                maxHeight={100}
              />
              <TouchableOpacity
                onPress={sendMessage}
                disabled={!input.trim() || sending}
                style={[styles.sendBtn, !input.trim() && { opacity: 0.5 }]}
              >
                <LinearGradient colors={pillActiveGradient} style={styles.sendGradient}>
                   <Ionicons name="arrow-up" size={20} color="#FFF" />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </Animatable.View>

        </View>
      </SafeAreaView>

      {drawerOpen && (
        <Pressable style={styles.backdrop} onPress={() => setDrawerOpen(false)}>
           <View style={StyleSheet.absoluteFill} />
        </Pressable>
      )}

      <Animated.View style={[styles.drawer, { transform: [{ translateX: drawerX }], backgroundColor: drawerGradient[0] }]}>
         <LinearGradient colors={drawerGradient} style={styles.drawerInner}>
            <View style={[styles.drawerHeader, { borderBottomColor: border, paddingTop: insets.top + 16 }]}>
               <Text style={[styles.drawerTitle, { color: textColor }]}>History</Text>
               <TouchableOpacity onPress={() => setDrawerOpen(false)} style={styles.drawerClose}>
                  <Ionicons name="close" size={24} color={muted} />
               </TouchableOpacity>
            </View>

            <FlatList
              data={chats}
              keyExtractor={c => c._id}
              contentContainerStyle={styles.drawerList}
              renderItem={({ item }) => {
                const isActive = currentChatId === item._id;
                return (
                  <TouchableOpacity
                    onPress={() => loadChat(item._id)}
                    style={[styles.chatItem, isActive && { backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)" }]}
                  >
                    <View style={styles.chatItemMain}>
                      <Ionicons name="chatbubble-outline" size={18} color={isActive ? popAccent : muted} />
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text style={[styles.chatItemTitle, { color: textColor }]} numberOfLines={1}>{chatTitleFallback(item)}</Text>
                        <Text style={[styles.chatItemDate, { color: muted }]}>{new Date(item.updatedAt).toLocaleDateString()}</Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={() => deleteChat(item._id)} style={styles.deleteBtn}>
                      <Ionicons name="trash-outline" size={16} color="#EF4444" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={() => <Text style={[styles.emptyDrawer, { color: muted }]}>No history</Text>}
            />

            <View style={[styles.drawerFooter, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
               <TouchableOpacity style={styles.newChatSidebar} onPress={() => { setCurrentChatId(null); setMessages([]); setDrawerOpen(false); }}>
                  <LinearGradient colors={pillActiveGradient} style={styles.sidebarBtnGradient}>
                     <Ionicons name="sparkles" size={18} color="#FFF" />
                     <Text style={styles.sidebarBtnText}>New Session</Text>
                  </LinearGradient>
               </TouchableOpacity>
            </View>
         </LinearGradient>
      </Animated.View>

    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fullScreen: { flex: 1 },
  safe: { flex: 1 },
  blob: { position: "absolute", borderRadius: 100, opacity: 0.1 },
  blobOne: { width: 300, height: 300, backgroundColor: "#3B82F6", top: -50, right: -100 },
  blobTwo: { width: 250, height: 250, backgroundColor: "#4F46E5", bottom: -50, left: -100 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: 1, gap: 10 },
  headerLeft: { flexDirection: "row", alignItems: "center" },
  headerBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: 4 },
  iconCircle: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  headerInfo: { flex: 1, alignItems: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800" },
  statusBadge: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#10B981", marginRight: 6 },
  statusText: { fontSize: 12, fontWeight: "600" },
  newChatGradient: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  modeSelector: { paddingVertical: 8 },
  modeSelectorContent: { paddingHorizontal: 16, gap: 8 },
  modeBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  modeBtnText: { fontSize: 13 },
  chatArea: { flex: 1 },
  listContent: { paddingVertical: 20, paddingHorizontal: 16 },
  msgRow: { marginVertical: 4, width: "100%" },
  msgRowLeft: { alignItems: "flex-start" },
  msgRowRight: { alignItems: "flex-end" },
  bubbleWrapper: { maxWidth: "85%" },
  msgBubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, borderWidth: 1 },
  userMsgText: { color: "#FFF", fontSize: 15, lineHeight: 21, fontWeight: "500" },
  botMsgText: { fontSize: 15, lineHeight: 21 },
  botBubble: { borderBottomLeftRadius: 4, borderTopLeftRadius: 20 },
  userBubbleWrapper: { borderBottomRightRadius: 4, borderTopRightRadius: 20 },
  typingWrap: { height: 20 },
  inputContainer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
  inputBox: { flexDirection: "row", alignItems: "center", borderRadius: 24, borderWidth: 1, paddingHorizontal: 16, minHeight: 44 },
  inputField: { flex: 1, fontSize: 15, paddingVertical: Platform.OS === "ios" ? 11 : 9 },
  sendBtn: { marginLeft: 8 },
  sendGradient: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  centeredPlaceholder: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", zIndex: -1 },
  emptyIconWrap: { width: 100, height: 100, borderRadius: 50, backgroundColor: "rgba(59,130,246,0.1)", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  emptyTitle: { fontSize: 22, fontWeight: "800", marginBottom: 10 },
  emptySub: { fontSize: 14, textAlign: "center", paddingHorizontal: 40, lineHeight: 20 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.4)", zIndex: 100 },
  drawer: { position: "absolute", top: 0, bottom: 0, left: 0, width: width * 0.8, zIndex: 101, borderTopRightRadius: 24, borderBottomRightRadius: 24, overflow: "hidden" },
  drawerInner: { flex: 1 },
  drawerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: 1 },
  drawerTitle: { fontSize: 17, fontWeight: "800" },
  drawerClose: { padding: 4 },
  drawerList: { padding: 16, flexGrow: 1 },
  chatItem: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 16, marginBottom: 8 },
  chatItemMain: { flex: 1, flexDirection: "row", alignItems: "center" },
  chatItemTitle: { fontSize: 14, fontWeight: "700" },
  chatItemDate: { fontSize: 11, marginTop: 2 },
  deleteBtn: { padding: 8 },
  emptyDrawer: { textAlign: "center", marginTop: 40, fontSize: 14 },
  drawerFooter: { paddingHorizontal: 20 },
  newChatSidebar: { borderRadius: 16, overflow: "hidden" },
  sidebarBtnGradient: { paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  sidebarBtnText: { color: "#FFF", fontWeight: "700", marginLeft: 10 },
});
