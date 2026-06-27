import React, { useContext, useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Modal, Animated, Pressable, Dimensions, Image, TextInput } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { io } from 'socket.io-client';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

const { width: SW } = Dimensions.get('window');

/* ══════════════════════════ DeleteModal ════════════════════════════════════ */
function DeleteModal({ visible, isDark, surface, textColor, muted, insets, title, subtitle, onClose, onDelete }) {
  const scaleA = useRef(new Animated.Value(0.85)).current;
  const fadeA  = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleA, { toValue: visible ? 1 : 0.85, useNativeDriver: true, tension: 80, friction: 9 }),
      Animated.timing(fadeA,  { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.58)", opacity: fadeA }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[dm.card, { backgroundColor: surface, transform: [{ scale: scaleA }] }]}>
          <TouchableOpacity onPress={onClose} style={[dm.xBtn, { backgroundColor: isDark ? "#1E293B" : "#F1F5F9" }]}>
            <Ionicons name="close" size={18} color={muted} />
          </TouchableOpacity>
          <View style={dm.iconWrap}>
            <View style={dm.iconCircle}>
              <Ionicons name="trash" size={32} color="#EF4444" />
            </View>
          </View>
          <Text style={[dm.title, { color: textColor }]}>{title}</Text>
          <Text style={[dm.sub, { color: muted }]}>{subtitle}</Text>
          <TouchableOpacity onPress={() => { onClose(); setTimeout(onDelete, 100); }} style={dm.delBtn}>
            <Ionicons name="trash-outline" size={18} color="#FFF" style={{ marginRight: 8 }} />
            <Text style={dm.delTxt}>Delete Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={dm.cancelBtn}>
            <Text style={[dm.cancelTxt, { color: muted }]}>Cancel</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}
const dm = StyleSheet.create({
  card:       { width: SW * 0.84, borderRadius: 24, padding: 24, paddingTop: 48, alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.25, shadowRadius: 20, elevation: 24 },
  xBtn:       { position: "absolute", top: 14, right: 14, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  iconWrap:   { marginBottom: 14 },
  iconCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: "#FEE2E2", alignItems: "center", justifyContent: "center" },
  title:      { fontSize: 20, fontWeight: "800", marginBottom: 6, textAlign: "center" },
  sub:        { fontSize: 13, marginBottom: 22, textAlign: "center" },
  delBtn:     { flexDirection: "row", alignItems: "center", backgroundColor: "#EF4444", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, width: "100%", marginBottom: 10, justifyContent: "center" },
  delTxt:     { color: "#FFF", fontWeight: "700", fontSize: 15 },
  cancelBtn:  { paddingVertical: 12, width: "100%", alignItems: "center" },
  cancelTxt:  { fontSize: 15, fontWeight: "600" },
});

/* ══════════════════════════ Main Screen ════════════════════════════════════ */
export default function ChatsListScreen() {
  const { isDark } = useContext(ThemeContext);
  const { token } = useContext(AuthContext);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [chats, setChats] = useState([]);
  const [consultations, setConsultations] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [chatToDelete, setChatToDelete] = useState(null); // { id, type } type: 'consultation'
  const [networkToDelete, setNetworkToDelete] = useState(null); // { id, type } type: 'network'
  const [searchQuery, setSearchQuery] = useState("");

  const tc = isDark ? '#F8FAFC' : '#0F172A';
  const mt = isDark ? '#94A3B8' : '#64748B';
  const sf = isDark ? '#1E293B' : '#FFFFFF';
  const bd = isDark ? '#334155' : '#E2E8F0';
  const bg = isDark ? '#0F172A' : '#F8FAFC';

  const fetchChats = useCallback(async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyer-chats`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (res.ok) setChats(data.chats || []);

      const cRes = await fetch(`${API_ORIGIN}/api/lawyer-consultations`, { headers: { Authorization: `Bearer ${token}` } });
      const cData = await cRes.json();
      if (cRes.ok) setConsultations(cData.data.consultations || []);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let alive = true;
    const newSocket = io(API_ORIGIN, { auth: { token }, transports: ['websocket'] });
    newSocket.on('online_users', ({ onlineUsers: users }) => { if (alive) setOnlineUsers(users || []); });
    newSocket.on('user_online',  ({ userId }) => { if (alive) setOnlineUsers(prev => prev.includes(userId) ? prev : [...prev, userId]); });
    newSocket.on('user_offline', ({ userId }) => { if (alive) setOnlineUsers(prev => prev.filter(id => id !== userId)); });
    newSocket.on('new_consultation_message', (msg) => {
      if (!alive) return;
      setConsultations(prev => {
        const updated = prev.map(c => c._id === msg.consultationId ? { ...c, lastMessage: msg, lastActivity: msg.createdAt } : c);
        return updated.sort((a, b) => new Date(b.lastActivity || 0) - new Date(a.lastActivity || 0));
      });
    });
    return () => { alive = false; newSocket.disconnect(); };
  }, [token]);

  useFocusEffect(useCallback(() => { fetchChats(); }, [fetchChats]));

  const formatTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 86400) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (diff < 172800) return 'Yesterday';
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const checkStatus = (msg) => {
    if (!msg || msg.senderModel !== 'Lawyer') return null;
    if (msg.isRead)      return <Ionicons name="checkmark-done" size={14} color="#3BBBFF" style={{ marginRight: 4 }} />;
    if (msg.isDelivered) return <Ionicons name="checkmark-done" size={14} color={mt} style={{ marginRight: 4 }} />;
    return <Ionicons name="checkmark" size={14} color={mt} style={{ marginRight: 4 }} />;
  };

  const deleteConsultation = async () => {
    if (!chatToDelete) return;
    const id = chatToDelete;
    setChatToDelete(null);
    try {
      const r = await fetch(`${API_ORIGIN}/api/lawyer-consultations/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setConsultations(p => p.filter(c => c._id !== id));
    } catch (_) {}
  };

  const deleteNetworkChat = async () => {
    if (!networkToDelete) return;
    const id = networkToDelete;
    setNetworkToDelete(null);
    try {
      const r = await fetch(`${API_ORIGIN}/lawyer-chats/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setChats(p => p.filter(c => c._id !== id));
    } catch (_) {}
  };

  const renderConsultation = (item) => {
    const user     = item.userId || {};
    const clientId = (user._id || user.id || '').toString();
    const name     = user.fullName || 'Client';
    const initial  = name.charAt(0).toUpperCase();
    const lm       = item.lastMessage || {};
    const cap      = lm.text?.replace(/^Shared file:.*$/, '').trim() || '📎 Attachment';
    const timeStr  = formatTime(item.lastActivity);
    const isUnread = lm.senderModel === 'User' && !item.isRead;
    const isOnline = clientId && onlineUsers.includes(clientId);

    return (
      <TouchableOpacity key={`c${item._id}`} style={[s.card, { backgroundColor: sf, borderColor: bd }]}
        onPress={() => navigation.navigate('ConsultationDetail', { consultationId: item._id, clientName: name, clientId: clientId, clientPhotoUrl: user.photoUrl || user.profilePhotoUrl })}
        onLongPress={() => setChatToDelete(item._id)} delayLongPress={400} activeOpacity={0.7}>
        <View style={s.avW}>
          {user.photoUrl || user.profilePhotoUrl ? (
            <Image source={{ uri: (user.photoUrl || user.profilePhotoUrl).startsWith('http') ? (user.photoUrl || user.profilePhotoUrl) : `${API_ORIGIN}${user.photoUrl || user.profilePhotoUrl}`.replace(/([^:]\/)\/+/g, "$1") }} style={[StyleSheet.absoluteFill, { borderRadius: 28, resizeMode: 'cover' }]} />
          ) : (
            <LinearGradient colors={['#10B981', '#059669']} style={s.avI}><Text style={s.avT}>{initial}</Text></LinearGradient>
          )}
          {isOnline && <View style={s.dot} />}
        </View>
        <View style={s.cR}>
          <View style={s.row}>
            <Text style={[s.name, { color: tc }]} numberOfLines={1}>{name}</Text>
            <Text style={[s.time, { color: isUnread ? '#10B981' : mt }]}>{timeStr}</Text>
          </View>
          <View style={s.rowB}>
            {checkStatus(lm)}
            <Text style={[s.prev, { color: isUnread ? tc : mt, fontWeight: isUnread ? '700' : '400' }]} numberOfLines={2}>
              {lm.senderModel === 'Lawyer' ? 'You: ' : ''}{cap}
            </Text>
          </View>
        </View>
        {isUnread && <View style={[s.uDot, { backgroundColor: '#10B981' }]} />}
      </TouchableOpacity>
    );
  };

  const renderLawyerChat = (item) => {
    const p       = item.participants || [];
    const name    = p[0]?.name || 'Lawyer';
    const initial = name.charAt(0).toUpperCase();
    const lm      = item.lastMessage || {};
    const cap     = lm.text?.replace(/^Shared file:.*$/, '').trim() || '📎 Attachment';
    const timeStr = formatTime(item.lastActivity);

    return (
      <TouchableOpacity key={`l${item._id}`} style={[s.card, { backgroundColor: sf, borderColor: bd }]}
        onPress={() => navigation.navigate('ChatDetail', { chatId: item._id, clientName: name, photoUrl: p[0]?.profilePhotoUrl || p[0]?.photoUrl, reportedId: p[0]?._id })}
        onLongPress={() => setNetworkToDelete(item._id)} delayLongPress={400} activeOpacity={0.7}>
        <View style={s.avW}>
          {p[0]?.profilePhotoUrl || p[0]?.photoUrl ? (
            <Image source={{ uri: (p[0]?.profilePhotoUrl || p[0]?.photoUrl).startsWith('http') ? (p[0]?.profilePhotoUrl || p[0]?.photoUrl) : `${API_ORIGIN}${p[0]?.profilePhotoUrl || p[0]?.photoUrl}`.replace(/([^:]\/)\/+/g, "$1") }} style={[StyleSheet.absoluteFill, { borderRadius: 28, resizeMode: 'cover' }]} />
          ) : (
            <LinearGradient colors={['#3B82F6', '#2563EB']} style={[StyleSheet.absoluteFill, { borderRadius: 28, alignItems: 'center', justifyContent: 'center' }]}><Text style={s.avT}>{initial}</Text></LinearGradient>
          )}
        </View>
        <View style={s.cR}>
          <View style={s.row}>
            <Text style={[s.name, { color: tc }]} numberOfLines={1}>{name}</Text>
            <Text style={[s.time, { color: mt }]}>{timeStr}</Text>
          </View>
          <View style={s.rowB}>
            <Text style={[s.prev, { color: mt }]} numberOfLines={2}>{cap}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const filteredConsultations = consultations.filter((c) => {
    const name = c.userId?.fullName?.toLowerCase() || "client";
    return name.includes(searchQuery.toLowerCase());
  });
  
  const filteredChats = chats.filter((c) => {
    const name = c.participants?.[0]?.name?.toLowerCase() || "lawyer";
    return name.includes(searchQuery.toLowerCase());
  });

  return (
    <View style={[s.root, { backgroundColor: bg }]}>
      <DeleteModal visible={!!chatToDelete} isDark={isDark} surface={sf} textColor={tc} muted={mt} insets={insets}
        title="Delete Consultation?" subtitle="This client conversation will be removed from your list."
        onClose={() => setChatToDelete(null)} onDelete={deleteConsultation} />
        
      <DeleteModal visible={!!networkToDelete} isDark={isDark} surface={sf} textColor={tc} muted={mt} insets={insets}
        title="Delete Chat?" subtitle="This network conversation will be removed."
        onClose={() => setNetworkToDelete(null)} onDelete={deleteNetworkChat} />

      <View style={[s.header, { paddingTop: Math.max(insets.top, 20), paddingHorizontal: 24, paddingBottom: 16 }]}>
        <Text style={[s.title, { color: tc }]}>Messages</Text>
      </View>
      
      <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={[s.searchBar, { backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.03)", borderColor: bd }]}>
          <Ionicons name="search" size={18} color={mt} style={{ marginRight: 8 }} />
          <TextInput
            style={{ flex: 1, color: tc, fontSize: 15 }}
            placeholder="Search by name..."
            placeholderTextColor={mt}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color="#3B82F6" /></View>
      ) : (
        <ScrollView contentContainerStyle={s.list} showsVerticalScrollIndicator={false}>
          {filteredConsultations.length > 0 && (
            <View style={s.sec}>
              <Text style={[s.secLbl, { color: mt }]}>Client Consultations</Text>
              {filteredConsultations.map(renderConsultation)}
            </View>
          )}

          {filteredChats.length > 0 && (
            <View style={s.sec}>
              <Text style={[s.secLbl, { color: mt }]}>Professional Network</Text>
              {filteredChats.map(renderLawyerChat)}
            </View>
          )}

          {filteredConsultations.length === 0 && filteredChats.length === 0 && (
            <View style={[s.empty, { borderColor: bd }]}>
              <View style={[s.emptyIcon, { backgroundColor: isDark ? '#1E293B' : '#EFF6FF' }]}>
                <Ionicons name="chatbubbles-outline" size={48} color="#3B82F6" />
              </View>
              <Text style={[s.emptyText, { color: tc }]}>No conversations yet</Text>
              <Text style={[s.emptySub, { color: mt }]}>Your chats with clients and colleagues will appear here.</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1 },
  header: { alignItems: 'flex-start', justifyContent: 'flex-end', paddingBottom: 10 },
  title:  { fontSize: 32, fontWeight: '900', letterSpacing: -0.5 },
  searchBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 44, borderRadius: 22, borderWidth: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list:   { padding: 20, paddingBottom: 40 },
  sec:    { marginBottom: 24 },
  secLbl: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12, marginLeft: 4 },
  
  card:   { flexDirection: 'row', padding: 16, borderRadius: 24, borderWidth: 1, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 3 },
  avW:    { width: 56, height: 56, marginRight: 16, borderRadius: 28, position: 'relative' },
  avI:    { flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avT:    { color: '#FFF', fontSize: 24, fontWeight: '800' },
  dot:    { position: 'absolute', bottom: -2, right: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: '#10B981', borderWidth: 3, borderColor: '#FFF' },
  
  cR:     { flex: 1, justifyContent: 'center' },
  row:    { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  name:   { fontSize: 17, fontWeight: '700', marginRight: 8, flexShrink: 1 },
  badge:  { backgroundColor: '#D1FAE5', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, marginRight: 'auto' },
  badgeTxt: { color: '#059669', fontSize: 10, fontWeight: '800' },
  time:   { fontSize: 13, fontWeight: '500', marginLeft: 'auto' },
  rowB:   { flexDirection: 'row', alignItems: 'center', paddingRight: 20 },
  prev:   { fontSize: 15, lineHeight: 20, flex: 1 },
  uDot:   { position: 'absolute', right: 16, top: 44, width: 10, height: 10, borderRadius: 5 },

  empty:  { alignItems: 'center', marginTop: '25%', padding: 40, borderWidth: 1, borderStyle: 'dashed', borderRadius: 24 },
  emptyIcon: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyText: { fontSize: 20, fontWeight: '800', marginBottom: 8 },
  emptySub:  { fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
