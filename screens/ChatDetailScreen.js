import React, { useContext, useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Image, StatusBar, Keyboard, LayoutAnimation, UIManager, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { io } from 'socket.io-client';
import * as DocumentPicker from "expo-document-picker";
import * as Linking from "expo-linking";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

export default function ChatDetailScreen({ route, navigation }) {
  const { chatId, clientName, photoUrl } = route.params;
  const { isDark } = useContext(ThemeContext);
  const { token, user } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [downloadingDoc, setDownloadingDoc] = useState(null);
  const [menuOpen,   setMenuOpen]   = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [repReason,  setRepReason]  = useState('Harassment');
  const [repCustom,  setRepCustom]  = useState('');
  const [reporting,  setReporting]  = useState(false);
  // Block / Unblock
  const [isBlocked,       setIsBlocked]       = useState(false);
  const [isBlockedByOther, setIsBlockedByOther] = useState(false);
  const [blockLoading,    setBlockLoading]    = useState(false);
  const [blockModalOpen,  setBlockModalOpen]  = useState(false);
  const [blockModalMode,  setBlockModalMode]  = useState('block');

  const flatListRef = useRef(null);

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

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? '#334155' : '#E2E8F0';
  const accent = '#3B82F6';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  useEffect(() => {
    // 1. Fetch initial chat history
    fetchHistory();
    fetchBlockStatus();

    // 2. Setup Socket.io
    const newSocket = io(API_ORIGIN, {
      auth: { token }
    });

    newSocket.on('connect', () => {
      newSocket.emit('joinLawyerChat', { chatId });
    });

    newSocket.on('newMessage', (msgObj) => {
      setMessages(prev => [...prev, msgObj]);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });

    setSocket(newSocket);

    return () => {
      newSocket.off('newMessage');
      newSocket.disconnect();
    };
  }, [chatId, token]);

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyer-chats/${chatId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setMessages(data.chat?.messages || []);
        // Setup initial scroll
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 200);
      }
    } catch (e) {
      console.warn("Chat history fetch error", e);
    } finally {
      setLoading(false);
    }
  };

  const fetchBlockStatus = async () => {
    try {
      const r = await fetch(`${API_ORIGIN}/lawyer-chats/${chatId}/block-status`, { headers: { Authorization: `Bearer ${token}` } });
      const j = await r.json();
      if (j.success) {
        setIsBlocked(j.data.isBlocked);
        setIsBlockedByOther(j.data.isBlockedByOther);
      }
    } catch (_) {}
  };

  const handleBlock = async () => {
    setBlockLoading(true);
    try {
      const endpoint = isBlocked ? 'unblock' : 'block';
      const r = await fetch(`${API_ORIGIN}/lawyer-chats/${chatId}/${endpoint}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const j = await r.json();
      if (j.success) {
        setIsBlocked(prev => !prev);
        setBlockModalOpen(false);
      } else {
        Alert.alert('Error', j.message || 'Action failed');
      }
    } catch (_) {
      Alert.alert('Error', 'Something went wrong');
    } finally {
      setBlockLoading(false);
    }
  };

  const handleSend = () => {
    if (!inputText.trim() || !socket) return;
    
    socket.emit('sendMessage', {
      chatId,
      text: inputText.trim()
    });

    setInputText('');
  };

  const submitLawyerReport = async () => {
    if (repReason === 'Other' && !repCustom.trim()) {
      Alert.alert('Error', 'Please specify a reason');
      return;
    }
    const rid = route.params.reportedId;
    if (!rid) {
      Alert.alert('Error', 'Participant ID not found');
      return;
    }
    setReporting(true);
    try {
      const res = await fetch(`${API_ORIGIN}/api/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          reportedId: rid,
          reportedModel: 'Lawyer',
          reason: repReason === 'Other' ? `Other: ${repCustom}` : repReason,
          description: `Reported from Network chat: ${chatId}`
        })
      });
      const data = await res.json();
      if (res.ok) {
        Alert.alert('Report Submitted', 'Admin will review this report shortly.');
        setReportOpen(false);
        setRepCustom('');
      } else {
        Alert.alert('Error', data.message || 'Failed to submit report');
      }
    } catch (_) {
      Alert.alert('Error', 'Something went wrong');
    } finally {
      setReporting(false);
    }
  };

  const handleAttachFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: "*/*" });
      if (result.canceled || !result.assets?.length) return;
      const fileUri = result.assets[0].uri;
      const mimeType = result.assets[0].mimeType || 'application/octet-stream';
      const fileName = result.assets[0].name || 'document';

      const form = new FormData();
      form.append("file", {
        uri: fileUri,
        name: fileName,
        type: mimeType,
      });

      const res = await fetch(`${API_ORIGIN}/lawyer-chats/${chatId}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'File upload failed');

      // The backend emits 'new_message' or 'newMessage' via socket, but if it emits a different name,
      // it's safer to just fetchHistory again or rely on the socket.
      // fetchHistory(); 
    } catch (e) {
      console.warn('attachment error', e);
    }
  };

  const downloadAndOpenDoc = async (att, messageId) => {
    if (!att?.url) return;
    try {
      setDownloadingDoc(messageId);
      const filename = att.fileName || `document_${Date.now()}`;
      const fileUri = FileSystem.documentDirectory + filename;
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      
      if (fileInfo.exists) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) await Sharing.shareAsync(fileUri);
        else await Linking.openURL(att.url);
        return;
      }
      
      const downloadResumable = FileSystem.createDownloadResumable(att.url, fileUri);
      const result = await downloadResumable.downloadAsync();
      
      if (result?.status === 200 || result?.uri) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) await Sharing.shareAsync(result.uri);
        else await Linking.openURL(att.url);
      } else {
        throw new Error("Download failed");
      }
    } catch(err) {
      Alert.alert("Error", "Unable to download this file now.");
      Linking.openURL(att.url);
    } finally {
      setDownloadingDoc(null);
    }
  };

  const renderMessage = ({ item }) => {
    const isMe = item.role === 'lawyer';
    // Format "10:30 AM"
    const infoStr = new Date(item.createdAt || item.time || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute:'2-digit' });

    return (
      <View style={[styles.msgWrapper, isMe ? styles.msgRight : styles.msgLeft, { flexDirection: 'row', alignItems: 'flex-end' }]}>
        {!isMe && (
          <View style={{ width: 28, height: 28, borderRadius: 14, marginRight: 8, overflow: 'hidden', marginBottom: 2 }}>
            {photoUrl ? (
              <Image source={{ uri: photoUrl.startsWith('http') ? photoUrl : `${API_ORIGIN}/${photoUrl}`.replace(/([^:]\/)\/+/g, "$1") }} style={{ width: '100%', height: '100%' }} />
            ) : (
              <LinearGradient colors={['#3B82F6', '#2563EB']} style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>{clientName?.charAt(0).toUpperCase()}</Text>
              </LinearGradient>
            )}
          </View>
        )}
        <View style={{ flexShrink: 1, alignItems: isMe ? 'flex-end' : 'flex-start' }}>
          <View style={[
            styles.msgBubble, 
            isMe ? [styles.myBubble, { backgroundColor: accent }] : [styles.theirBubble, { backgroundColor: surface, borderColor: border }]
          ]}>
            <Text style={[styles.msgText, isMe ? { color: '#FFF' } : { color: textColor }]}>
              {item.text}
            </Text>
            {item.attachments && item.attachments.length > 0 && item.attachments.map((att, i) => {
              const isImg = att.fileType?.startsWith('image/') || att.url?.match(/\.(jpeg|jpg|gif|png|webp)$/i);
              if (isImg) {
                return (
                  <TouchableOpacity key={i} onPress={() => Linking.openURL(att.url)} style={{ marginTop: 4, marginBottom: 4, width: '100%' }}>
                    <Image source={{ uri: att.url }} style={{ width: '100%', aspectRatio: 1, borderRadius: 12 }} resizeMode="cover" />
                  </TouchableOpacity>
                );
              }
              return (
                <TouchableOpacity key={i} onPress={() => downloadAndOpenDoc(att, item._id)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: isDark ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.06)', padding: 6, borderRadius: 6, marginTop: 4 }}>
                  {downloadingDoc === item._id ? (
                    <ActivityIndicator size="small" color={isMe ? '#fff' : accent} style={{ marginRight: 4 }} />
                  ) : (
                    <Ionicons name="document-attach" size={14} color={isMe ? '#fff' : accent} />
                  )}
                  <Text style={{ color: isMe ? '#fff' : accent, marginLeft: downloadingDoc === item._id ? 0 : 4, fontSize: 13, flex: 1 }} numberOfLines={1}>{att.fileName}</Text>
                </TouchableOpacity>
              )
            })}
          </View>
          <Text style={[styles.msgTime, { color: muted }]}>{infoStr}</Text>
        </View>
      </View>
    );
  };

  return (
    <>
    <View style={[styles.container, { backgroundColor: background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <View style={{ flex: 1 }}>
        
        {/* Header */}
        <View style={[styles.header, { backgroundColor: surface, borderBottomColor: border, paddingTop: insets.top }]}>
           <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color={textColor} />
           </TouchableOpacity>
           <View style={{ flex: 1 }}>
              <Text style={[styles.headerName, { color: textColor }]} numberOfLines={1}>{clientName}</Text>
              <Text style={[styles.headerStatus, { color: accent }]}>Lawyer</Text>
           </View>
           <TouchableOpacity style={{ padding: 8 }} onPress={() => setMenuOpen(true)}>
             <Ionicons name="ellipsis-vertical" size={22} color={textColor} />
           </TouchableOpacity>
        </View>

        {/* Meatball Menu Modal */}
        <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
          <Pressable style={modalStyles.menuOverlay} onPress={() => setMenuOpen(false)}>
            <View style={[modalStyles.menuContent, { backgroundColor: surface, borderColor: border }]}>
              <TouchableOpacity style={modalStyles.menuItem} onPress={() => {
                setMenuOpen(false);
                setBlockModalMode(isBlocked ? 'unblock' : 'block');
                setBlockModalOpen(true);
              }}>
                <Ionicons name={isBlocked ? 'lock-open-outline' : 'ban-outline'} size={20} color={isBlocked ? '#F59E0B' : '#EF4444'} />
                <Text style={[modalStyles.menuItemTxt, { color: isBlocked ? '#F59E0B' : '#EF4444' }]} numberOfLines={1}>
                  {isBlocked ? `Unblock ${clientName}` : `Block ${clientName}`}
                </Text>
              </TouchableOpacity>
              <View style={[modalStyles.menuSep, { backgroundColor: border }]} />
              <TouchableOpacity style={modalStyles.menuItem} onPress={() => { setMenuOpen(false); setReportOpen(true); }}>
                <Ionicons name="flag-outline" size={20} color="#EF4444" />
                <Text style={[modalStyles.menuItemTxt, { color: "#EF4444" }]} numberOfLines={1}>Report Lawyer</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Modal>

        {/* Report Modal */}
        <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
          <View style={modalStyles.reportOverlay}>
            <View style={[modalStyles.reportContent, { backgroundColor: surface }]}>
              <View style={modalStyles.reportHeader}>
                <Text style={[modalStyles.reportTitle, { color: textColor }]}>Report Lawyer</Text>
                <TouchableOpacity onPress={() => setReportOpen(false)}>
                  <Ionicons name="close" size={24} color={muted} />
                </TouchableOpacity>
              </View>
              
              <Text style={[modalStyles.reportSub, { color: muted }]}>Why are you reporting this lawyer?</Text>
              
              <View style={modalStyles.reasonList}>
                {['Harassment', 'Spam', 'Misleading', 'Unprofessional', 'Fake Profile', 'Other'].map(r => (
                  <TouchableOpacity key={r} style={[modalStyles.reasonItem, { borderBottomColor: border }]} onPress={() => setRepReason(r)}>
                    <Text style={[modalStyles.reasonTxt, { color: textColor, fontWeight: repReason === r ? '700' : '400' }]}>{r}</Text>
                    {repReason === r && <Ionicons name="checkmark-circle" size={20} color={accent} />}
                  </TouchableOpacity>
                ))}
              </View>

              {repReason === 'Other' && (
                <TextInput
                  style={[modalStyles.repInp, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', color: textColor, borderColor: border }]}
                  placeholder="Tell us more..."
                  placeholderTextColor={muted}
                  value={repCustom}
                  onChangeText={setRepCustom}
                  multiline
                />
              )}

              <TouchableOpacity style={[modalStyles.subBtn, { backgroundColor: '#EF4444' }]} onPress={submitLawyerReport} disabled={reporting}>
                {reporting ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={modalStyles.subBtnTxt}>Submit Report</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Block Banner */}
        {(isBlocked || isBlockedByOther) && (
          <View style={[modalStyles.blockBanner, { backgroundColor: isBlocked ? '#F59E0B18' : '#6B728018', borderBottomColor: isBlocked ? '#F59E0B40' : '#6B728040' }]}>
            <Ionicons name={isBlocked ? 'ban-outline' : 'lock-closed-outline'} size={15} color={isBlocked ? '#F59E0B' : muted} style={{ marginRight: 8 }} />
            <Text style={[modalStyles.blockBannerTxt, { color: isBlocked ? '#F59E0B' : muted }]}>
              {isBlocked
                ? `You blocked ${clientName}. Tap ⋮ menu to unblock.`
                : `You can't send messages to ${clientName}.`}
            </Text>
          </View>
        )}

        {/* Chat Area */}
        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ActivityIndicator size="large" color={accent} />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item, index) => item._id || String(index)}
            renderItem={renderMessage}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          />
        )}

        {/* Input Area */}
        <View style={[styles.inputContainer, { backgroundColor: surface, borderTopColor: border, paddingBottom: keyboardHeight > 0 ? keyboardHeight + (Platform.OS === 'android' ? 10 : 0) : Math.max(insets.bottom, 12) }]}>
          <TouchableOpacity onPress={handleAttachFile} style={{ padding: 10 }} disabled={isBlocked || isBlockedByOther}>
            <Ionicons name="link" size={24} color={(isBlocked || isBlockedByOther) ? muted + '40' : muted} />
          </TouchableOpacity>
          <TextInput
            style={[styles.input, { backgroundColor: background, color: textColor, opacity: (isBlocked || isBlockedByOther) ? 0.5 : 1 }]}
            placeholder={isBlocked ? 'Unblock to send messages' : isBlockedByOther ? 'Cannot send messages' : 'Write a reply...'}
            placeholderTextColor={muted}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={1000}
            editable={!isBlocked && !isBlockedByOther}
          />
          <TouchableOpacity 
            style={[styles.sendBtn, { opacity: inputText.trim() && !isBlocked && !isBlockedByOther ? 1 : 0.4 }]} 
            onPress={handleSend}
            disabled={!inputText.trim() || isBlocked || isBlockedByOther}
          >
            <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={styles.sendGradient}>
               <Ionicons name="send" size={18} color="#FFF" style={{ marginLeft: 3 }} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
        </View>
      </View>

      {/* Block Confirmation Modal */}
      <Modal visible={blockModalOpen} transparent animationType="none" onRequestClose={() => setBlockModalOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
            <Pressable style={{ flex: 1 }} onPress={() => setBlockModalOpen(false)} />
          </View>
          <View style={[modalStyles.blockCard, { backgroundColor: surface }]}>
            <TouchableOpacity onPress={() => setBlockModalOpen(false)} style={[modalStyles.blockXBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
              <Ionicons name="close" size={18} color={muted} />
            </TouchableOpacity>
            <View style={[modalStyles.blockIconWrap, { backgroundColor: blockModalMode === 'block' ? '#FEE2E2' : '#FEF3C7' }]}>
              <Ionicons name={blockModalMode === 'block' ? 'ban' : 'lock-open'} size={36} color={blockModalMode === 'block' ? '#EF4444' : '#F59E0B'} />
            </View>
            <Text style={[modalStyles.blockTitle, { color: textColor }]}>
              {blockModalMode === 'block' ? `Block ${clientName}?` : `Unblock ${clientName}?`}
            </Text>
            <Text style={[modalStyles.blockSub, { color: muted }]}>
              {blockModalMode === 'block'
                ? `${clientName} won't be able to send you messages until you unblock them.`
                : `${clientName} will be able to send you messages again.`}
            </Text>
            <TouchableOpacity
              onPress={handleBlock}
              disabled={blockLoading}
              style={[modalStyles.blockConfirmBtn, { backgroundColor: blockModalMode === 'block' ? '#EF4444' : '#F59E0B' }]}
            >
              {blockLoading
                ? <ActivityIndicator size="small" color="#FFF" />
                : <Text style={modalStyles.blockConfirmTxt}>{blockModalMode === 'block' ? 'Block' : 'Unblock'}</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setBlockModalOpen(false)} style={modalStyles.blockCancelBtn}>
              <Text style={[modalStyles.blockCancelTxt, { color: muted }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, zIndex: 10 },
  backBtn: { padding: 8, marginRight: 8 },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 18, fontWeight: '700' },
  headerStatus: { fontSize: 12, fontWeight: '600' },

  list: { padding: 16, paddingBottom: 24 },
  
  msgWrapper: { marginBottom: 16, maxWidth: '85%' },
  msgLeft: { alignSelf: 'flex-start' },
  msgRight: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  
  msgBubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20 },
  theirBubble: { borderWidth: 1, borderBottomLeftRadius: 4 },
  myBubble: { borderBottomRightRadius: 4, shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 2 },
  
  msgText: { fontSize: 15, lineHeight: 22 },
  msgTime: { fontSize: 10, marginTop: 4, alignSelf: 'flex-end' },

  inputContainer: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 6, paddingTop: 8, gap: 5, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: 24, paddingHorizontal: 16, paddingVertical: Platform.OS === 'ios' ? 11 : 9, fontSize: 15, maxHeight: 120, minHeight: 44 },
  sendBtn: { marginLeft: 4, marginBottom: 2 },
  sendGradient: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }
});

const modalStyles = StyleSheet.create({
  menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.1)' },
  menuContent: { position: 'absolute', top: 60, right: 20, minWidth: 200, maxWidth: 280, borderRadius: 16, borderWidth: 1, paddingVertical: 8, elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8 },
  menuItem:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, gap: 12 },
  menuItemTxt: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  menuSep:     { height: 1, marginHorizontal: 12 },
  
  reportOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  reportContent: { borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingBottom: Platform.OS === 'ios' ? 40 : 24 },
  reportHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  reportTitle:   { fontSize: 20, fontWeight: '800' },
  reportSub:     { fontSize: 14, marginBottom: 20 },
  reasonList:    { marginBottom: 20 },
  reasonItem:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1 },
  reasonTxt:     { fontSize: 15 },
  repInp:        { borderRadius: 16, padding: 15, height: 100, textAlignVertical: 'top', borderWidth: 1, marginBottom: 20 },
  subBtn:        { height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  subBtnTxt:     { color: '#FFF', fontSize: 16, fontWeight: '700' },

  // Block banner
  blockBanner:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  blockBannerTxt: { fontSize: 13, fontWeight: '500', flex: 1 },

  // Block modal
  blockCard:       { width: '84%', borderRadius: 28, padding: 24, paddingTop: 52, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 24 },
  blockXBtn:       { position: 'absolute', top: 14, right: 14, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  blockIconWrap:   { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  blockTitle:      { fontSize: 20, fontWeight: '800', marginBottom: 8, textAlign: 'center' },
  blockSub:        { fontSize: 13, marginBottom: 24, textAlign: 'center', lineHeight: 20, paddingHorizontal: 8 },
  blockConfirmBtn: { width: '100%', height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  blockConfirmTxt: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  blockCancelBtn:  { paddingVertical: 12, width: '100%', alignItems: 'center' },
  blockCancelTxt:  { fontSize: 15, fontWeight: '600' },
});
