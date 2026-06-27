/**
 * ConsultationDetailScreen.js — Lawyer side
 * Mirrors client chat screen: merged bubbles, beautiful modals, swipe-to-reply
 */
import React, { useState, useEffect, useRef, useContext } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList,
  KeyboardAvoidingView, Platform, ActivityIndicator, Image, Animated,
  Modal, StatusBar, Pressable, Dimensions, Alert, PanResponder,
  Keyboard, LayoutAnimation, UIManager,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { io } from 'socket.io-client';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Linking from 'expo-linking';
import { useVideoPlayer, VideoView } from "expo-video";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

const { width: SW } = Dimensions.get('window');
const IMG_W = Math.min(SW * 0.6, 250);
const IMG_H = Math.round(IMG_W * 0.78);

const isImg = (a) => a.fileType?.startsWith('image/') || a.url?.match(/\.(jpeg|jpg|png|gif|webp)$/i);
const isVid = (a) => a.fileType?.startsWith('video/') || a.url?.match(/\.(mp4|mov|avi|mkv|webm)$/i);

const renderTextWithLinks = (text, isMe, tc, msStyles, onOpenLink) => {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)|(www\.[^\s]+)|(?:[a-zA-Z0-9-]+\.)+(?:com|org|net|edu|gov|io|co|me|tech|site|xyz|app|dev|biz|info|pk|in|uk|au|ca|us|tv|ai)\b(?:\/[^\s]*)?/ig;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = urlRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.substring(lastIndex, match.index), isLink: false });
    }
    parts.push({ text: match[0], isLink: true });
    lastIndex = urlRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.substring(lastIndex), isLink: false });
  }

  return (
    <Text style={[msStyles.txt, { color: isMe ? '#FFF' : tc }]}>
      {parts.map((p, i) => 
        p.isLink ? (
          <Text key={i} style={{ color: isMe ? '#E0F2FE' : '#3B82F6', textDecorationLine: 'underline' }} onPress={() => onOpenLink && onOpenLink(p.text)}>
            {p.text}
          </Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        )
      )}
    </Text>
  );
};
/* ══════════════════════════ SwipeableRow ═══════════════════════════════════ */
const SwipeableRow = React.memo(({ ac, onSwipe, children }) => {
  const tx = useRef(new Animated.Value(0)).current;
  const op = useRef(new Animated.Value(0)).current;
  const sc = useRef(new Animated.Value(0.5)).current;
  const fired = useRef(false);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderGrant: () => { fired.current = false; },
    onPanResponderMove: (_, g) => {
      if (g.dx > 0 && g.dx <= 90) {
        tx.setValue(g.dx);
        const p = Math.min(g.dx / 55, 1);
        op.setValue(p); sc.setValue(0.5 + p * 0.5);
        if (g.dx > 55 && !fired.current) { fired.current = true; onSwipe?.(); }
      }
    },
    onPanResponderRelease: () => {
      Animated.spring(tx, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
      Animated.timing(op, { toValue: 0, duration: 160, useNativeDriver: true }).start();
      sc.setValue(0.5); fired.current = false;
    },
    onPanResponderTerminate: () => { tx.setValue(0); op.setValue(0); sc.setValue(0.5); fired.current = false; },
  })).current;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Animated.View style={{ position: 'absolute', left: 8, opacity: op, transform: [{ scale: sc }] }}>
        <View style={{ backgroundColor: ac + '22', borderRadius: 16, padding: 6 }}>
          <Ionicons name="arrow-undo" size={15} color={ac} />
        </View>
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={{ flex: 1, transform: [{ translateX: tx }] }}>
        {children}
      </Animated.View>
    </View>
  );
});

/* ══════════════════════════ FilePickerModal ════════════════════════════════ */
function FilePickerModal({ visible, isDark, surface, textColor, muted, insets, onPickImg, onPickVid, onPickDoc, onClose }) {
  const slideY = useRef(new Animated.Value(400)).current;
  const fadeA  = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideY, { toValue: visible ? 0 : 400, useNativeDriver: true, tension: 70, friction: 10 }),
      Animated.timing(fadeA,  { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible]);

  const CARDS = [
    { icon: 'image',         label: 'Photo',    color: '#3B82F6', bg: '#EFF6FF', action: onPickImg },
    { icon: 'videocam',      label: 'Video',    color: '#A855F7', bg: '#FAF5FF', action: onPickVid },
    { icon: 'document-text', label: 'Document', color: '#F59E0B', bg: '#FFFBEB', action: onPickDoc },
  ];

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.54)', opacity: fadeA }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[fp.sheet, { backgroundColor: surface, paddingBottom: insets.bottom + 24, transform: [{ translateY: slideY }] }]}>
          <View style={fp.hRow}>
            <View style={{ flex: 1 }}>
              <Text style={[fp.title, { color: textColor }]}>Share Something</Text>
              <Text style={[fp.sub, { color: muted }]}>Choose what to send</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={[fp.xBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
              <Ionicons name="close" size={20} color={muted} />
            </TouchableOpacity>
          </View>
          <View style={fp.cards}>
            {CARDS.map(({ icon, label, color, bg, action }) => (
              <TouchableOpacity key={label} onPress={() => { onClose(); setTimeout(action, 200); }} style={fp.cardWrap}>
                <View style={[fp.cardIcon, { backgroundColor: isDark ? color + '22' : bg, borderColor: color + '30' }]}>
                  <Ionicons name={icon} size={30} color={color} />
                </View>
                <Text style={[fp.cardLabel, { color: textColor }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity onPress={onClose} style={[fp.cancelBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
            <Text style={[fp.cancelTxt, { color: muted }]}>Cancel</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}
const fp = StyleSheet.create({
  sheet:     { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, elevation: 24, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.18, shadowRadius: 14 },
  hRow:      { flexDirection: 'row', alignItems: 'flex-start', padding: 22, paddingBottom: 16 },
  title:     { fontSize: 18, fontWeight: '800' },
  sub:       { fontSize: 13, marginTop: 3 },
  xBtn:      { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cards:     { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 16, marginBottom: 20 },
  cardWrap:  { alignItems: 'center', flex: 1 },
  cardIcon:  { width: 72, height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 8, borderWidth: 1 },
  cardLabel: { fontSize: 13, fontWeight: '700' },
  cancelBtn: { marginHorizontal: 20, borderRadius: 16, padding: 14, alignItems: 'center' },
  cancelTxt: { fontSize: 15, fontWeight: '600' },
});

/* ══════════════════════════ DeleteModal ════════════════════════════════════ */
function DeleteModal({ visible, isDark, surface, textColor, muted, isMyMsg, onClose, onEveryone, onForMe }) {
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
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.58)', opacity: fadeA }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[dm.card, { backgroundColor: surface, transform: [{ scale: scaleA }] }]}>
          <TouchableOpacity onPress={onClose} style={[dm.xBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
            <Ionicons name="close" size={18} color={muted} />
          </TouchableOpacity>
          <View style={dm.iconWrap}>
            <View style={dm.iconCircle}>
              <Ionicons name="trash" size={32} color="#EF4444" />
            </View>
          </View>
          <Text style={[dm.title, { color: textColor }]}>Delete Message?</Text>
          <Text style={[dm.sub, { color: muted }]}>Choose who to delete this for</Text>
          {isMyMsg && (
            <TouchableOpacity onPress={() => { onClose(); setTimeout(onEveryone, 100); }} style={dm.evBtn}>
              <Ionicons name="globe-outline" size={18} color="#FFF" style={{ marginRight: 8 }} />
              <Text style={dm.evTxt}>Delete for Everyone</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => { onClose(); setTimeout(onForMe, 100); }}
            style={[dm.meBtn, { borderColor: isDark ? '#334155' : '#E2E8F0', backgroundColor: isDark ? '#1E293B' : '#F8FAFC' }]}>
            <Ionicons name="person-outline" size={18} color={textColor} style={{ marginRight: 8 }} />
            <Text style={{ color: textColor, fontWeight: '600', fontSize: 15 }}>Delete for Me</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={dm.ca}>
            <Text style={{ color: muted, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}
const dm = StyleSheet.create({
  card:     { width: SW * 0.84, borderRadius: 24, padding: 24, paddingTop: 48, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.25, shadowRadius: 20, elevation: 24 },
  xBtn:     { position: 'absolute', top: 14, right: 14, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { marginBottom: 14 },
  iconCircle:{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center' },
  title:    { fontSize: 20, fontWeight: '800', marginBottom: 6, textAlign: 'center' },
  sub:      { fontSize: 13, marginBottom: 22, textAlign: 'center' },
  evBtn:    { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EF4444', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, width: '100%', marginBottom: 10, justifyContent: 'center' },
  evTxt:    { color: '#FFF', fontWeight: '700', fontSize: 15 },
  meBtn:    { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, width: '100%', marginBottom: 8, borderWidth: 1, justifyContent: 'center' },
  ca:       { paddingVertical: 12, width: '100%', alignItems: 'center' },
});

/* ══════════════════════════ LinkWarningModal ═══════════════════════════════ */
function LinkWarningModal({ visible, link, isDark, surface, textColor, muted, insets, onClose, onProceed }) {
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
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.6)", opacity: fadeA }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[lwmS.card, { backgroundColor: surface, transform: [{ scale: scaleA }] }]}>
          <TouchableOpacity onPress={onClose} style={[lwmS.xBtn, { backgroundColor: isDark ? "#1E293B" : "#F1F5F9" }]}>
            <Ionicons name="close" size={18} color={muted} />
          </TouchableOpacity>
          <View style={lwmS.iconWrap}>
            <View style={[lwmS.iconCircle, { backgroundColor: isDark ? "#1E3A8A" : "#DBEAFE" }]}>
              <Ionicons name="earth" size={36} color="#3B82F6" />
              <View style={[lwmS.iconSub, { backgroundColor: surface }]}>
                <Ionicons name="warning" size={16} color="#F59E0B" />
              </View>
            </View>
          </View>
          <Text style={[lwmS.title, { color: textColor }]}>Leaving LawyerHub</Text>
          <Text style={[lwmS.sub, { color: muted }]}>You're about to open an external link. We can't verify its safety, so please be careful!</Text>
          <View style={[lwmS.linkWrap, { backgroundColor: isDark ? "#0F172A" : "#F8FAFC", borderColor: isDark ? "#334155" : "#E2E8F0" }]}>
             <Ionicons name="link" size={16} color={muted} style={{ marginRight: 8 }} />
             <Text style={[lwmS.linkTxt, { color: textColor }]} numberOfLines={1}>{link}</Text>
          </View>
          <TouchableOpacity onPress={() => { onClose(); setTimeout(onProceed, 100); }} style={lwmS.proceedBtn}>
            <Text style={lwmS.proceedTxt}>Continue to Link</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFF" style={{ marginLeft: 6 }} />
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={lwmS.cancelBtn}>
            <Text style={[lwmS.cancelTxt, { color: muted }]}>Go Back</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}
const lwmS = StyleSheet.create({
  card:       { width: SW * 0.86, borderRadius: 28, padding: 24, paddingTop: 36, alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 24 },
  xBtn:       { position: "absolute", top: 16, right: 16, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", zIndex: 10 },
  iconWrap:   { marginBottom: 18 },
  iconCircle: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", position: "relative" },
  iconSub:    { position: "absolute", bottom: -2, right: -4, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  title:      { fontSize: 22, fontWeight: "800", marginBottom: 8, textAlign: "center", letterSpacing: -0.5 },
  sub:        { fontSize: 13, marginBottom: 20, textAlign: "center", lineHeight: 20, paddingHorizontal: 4 },
  linkWrap:   { flexDirection: "row", alignItems: "center", width: "100%", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1, marginBottom: 24 },
  linkTxt:    { fontSize: 13, fontWeight: "500", flex: 1 },
  proceedBtn: { flexDirection: "row", alignItems: "center", backgroundColor: "#3B82F6", borderRadius: 16, paddingVertical: 16, paddingHorizontal: 20, width: "100%", marginBottom: 12, justifyContent: "center", shadowColor: "#3B82F6", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 8 },
  proceedTxt: { color: "#FFF", fontWeight: "800", fontSize: 16 },
  cancelBtn:  { paddingVertical: 12, width: "100%", alignItems: "center" },
  cancelTxt:  { fontSize: 15, fontWeight: "600" },
});

/* ══════════════════════════ ActionSheet ════════════════════════════════════ */
function ActionSheet({ visible, item, isMyMsg, isDark, textColor, muted, surface, accent, insets, onClose, onReply, onEdit, onDelete }) {
  const slideY = useRef(new Animated.Value(500)).current;
  const fadeA  = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideY, { toValue: visible ? 0 : 500, useNativeDriver: true, tension: 65, friction: 9 }),
      Animated.timing(fadeA,  { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [visible]);
  if (!item) return null;

  const imgAtt = (item.attachments || []).find(isImg);
  const vidAtt = (item.attachments || []).find(isVid);
  const docAtt = (item.attachments || []).find(a => !isImg(a) && !isVid(a));
  const cap = item.text?.replace(/^Shared file:.*$/, '').trim();
  const preview = cap || (imgAtt ? '🖼  Image' : vidAtt ? '🎥  Video' : docAtt ? `📎  ${docAtt.fileName}` : '');
  const canEdit = isMyMsg && !!cap && !item.deletedForEveryone;

  const Row = ({ icon, label, color, onPressAct }) => (
    <TouchableOpacity onPress={() => { onClose(); setTimeout(onPressAct, 180); }}
      style={[as.row, { backgroundColor: isDark ? color + '18' : color + '10', borderColor: color + '28' }]}>
      <View style={[as.rowIco, { backgroundColor: color + (isDark ? '28' : '18') }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={[as.rowLbl, { color: textColor }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={14} color={color + '80'} />
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.52)', opacity: fadeA }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[as.sheet, { backgroundColor: surface, paddingBottom: insets.bottom + 16, transform: [{ translateY: slideY }] }]}>
          <View style={[as.handle, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginBottom: 14 }}>
            <Text style={{ color: isDark ? '#64748B' : '#94A3B8', fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' }}>Message Options</Text>
            <TouchableOpacity onPress={onClose} style={[as.xBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
              <Ionicons name="close" size={16} color={muted} />
            </TouchableOpacity>
          </View>
          <View style={[as.prev, { backgroundColor: isDark ? '#0F172A' : '#F0FFF8' }]}>
            <Text numberOfLines={2} style={{ color: textColor, fontSize: 14, lineHeight: 20 }}>{preview}</Text>
          </View>
          <Row icon="arrow-undo-outline" label="Reply"  color="#3B82F6" onPressAct={onReply} />
          {canEdit && <Row icon="create-outline" label="Edit" color="#F59E0B" onPressAct={onEdit} />}
          <Row icon="trash-outline" label="Delete" color="#EF4444" onPressAct={onDelete} />
          <TouchableOpacity onPress={onClose} style={[as.ca, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
            <Text style={{ color: muted, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}
const as = StyleSheet.create({
  sheet:  { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, elevation: 22, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.18, shadowRadius: 14 },
  handle: { width: 42, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 12, marginBottom: 16 },
  xBtn:   { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  prev:   { marginHorizontal: 16, marginBottom: 14 },
  row:    { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 10, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16, borderWidth: 1 },
  rowIco: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  rowLbl: { fontSize: 15, fontWeight: '600', flex: 1 },
  ca:     { marginHorizontal: 16, marginTop: 4, borderRadius: 16, padding: 14, alignItems: 'center' },
});

/* ══════════════════════════ Helpers ═════════════════════════════════════════ */
const getDocMeta = (fileName = '') => {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (['pdf'].includes(ext))                         return { icon: 'document-text', color: '#EF4444', label: 'PDF' };
  if (['doc', 'docx'].includes(ext))                return { icon: 'document',      color: '#3B82F6', label: 'Word' };
  if (['xls', 'xlsx', 'csv'].includes(ext))         return { icon: 'grid',          color: '#10B981', label: 'Excel' };
  if (['ppt', 'pptx'].includes(ext))                return { icon: 'easel',         color: '#F59E0B', label: 'PPT' };
  if (['zip', 'rar', '7z'].includes(ext))           return { icon: 'archive',       color: '#8B5CF6', label: 'Archive' };
  if (['mp3', 'wav', 'aac', 'm4a'].includes(ext))   return { icon: 'musical-notes', color: '#EC4899', label: 'Audio' };
  return { icon: 'document-attach', color: '#64748B', label: ext?.toUpperCase() || 'File' };
};

/* ══════════════════════════ AttachPreview ══════════════════════════════════════ */
function AttachPreview({ config, ac, insets, onSend, onCancel }) {
  const [cap, setCap]     = useState('');
  const [busy, setBusy]   = useState(false);
  const [muted, setMuted] = useState(false);
  useEffect(() => { if (!config) { setCap(''); setMuted(false); } }, [config]);
  if (!config) return null;

  const docMeta = config.type === 'document' ? getDocMeta(config.fileName) : null;

  const go = async () => {
    setBusy(true);
    await onSend(cap.trim(), muted);
    setBusy(false);
    setCap('');
  };

  return (
    <Modal visible={!!config} transparent={false} animationType="slide" statusBarTranslucent onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 12 }}>
          <TouchableOpacity onPress={onCancel} style={{ backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 20, padding: 8 }}>
            <Ionicons name="close" size={22} color="#FFF" />
          </TouchableOpacity>
          <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 15, marginLeft: 14, flex: 1 }} numberOfLines={1}>
            {config.type === 'video' ? 'Video Preview' : config.type === 'document' ? 'Document' : config.fileName}
          </Text>
          {/* Mute toggle for video */}
          {config.type === 'video' && (
            <TouchableOpacity
              onPress={() => setMuted(m => !m)}
              style={{ backgroundColor: muted ? '#EF4444' : 'rgba(255,255,255,0.12)', borderRadius: 20, padding: 9, marginLeft: 8 }}
            >
              <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="#FFF" />
            </TouchableOpacity>
          )}
        </View>

        {/* Preview area */}
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          {config.type === 'image' && <Image source={{ uri: config.uri }} style={{ width: SW, flex: 1 }} resizeMode="contain" />}
          {config.type === 'video' && (
            <PreviewVideoPlayer config={config} muted={muted} />
          )}
          {config.type === 'document' && (
            <View style={{ gap: 16, alignItems: 'center', paddingHorizontal: 32, width: '100%' }}>
              {/* WhatsApp-style doc preview card */}
              <View style={{
                backgroundColor: 'rgba(255,255,255,0.08)',
                borderRadius: 20,
                padding: 24,
                width: '100%',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.1)',
              }}>
                {/* Color strip at top */}
                <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 5, backgroundColor: docMeta.color, borderTopLeftRadius: 20, borderTopRightRadius: 20 }} />
                <View style={{ width: 80, height: 80, borderRadius: 20, backgroundColor: docMeta.color + '25', alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 14 }}>
                  <Ionicons name={docMeta.icon} size={44} color={docMeta.color} />
                </View>
                {/* File type badge */}
                <View style={{ backgroundColor: docMeta.color, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 12 }}>
                  <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>{docMeta.label}</Text>
                </View>
                {/* File name */}
                <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '700', textAlign: 'center', marginBottom: 6 }} numberOfLines={3}>
                  {config.fileName}
                </Text>
                {config.fileSize && (
                  <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>
                    {config.fileSize >= 1024 * 1024
                      ? `${(config.fileSize / (1024 * 1024)).toFixed(2)} MB`
                      : `${(config.fileSize / 1024).toFixed(1)} KB`}
                  </Text>
                )}
              </View>
              <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, textAlign: 'center' }}>
                You can add a caption below before sending
              </Text>
            </View>
          )}
        </View>

        {/* Caption + Send */}
        <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: 'rgba(0,0,0,0.8)', flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <TextInput
            placeholder="Add a caption…" placeholderTextColor="rgba(255,255,255,0.38)"
            style={{ flex: 1, color: '#FFF', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 22, paddingHorizontal: 16, paddingVertical: Platform.OS === 'ios' ? 11 : 9, fontSize: 15, maxHeight: 110 }}
            value={cap} onChangeText={setCap} multiline
          />
          <TouchableOpacity onPress={go} disabled={busy}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: ac, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
            {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Ionicons name="send" size={20} color="#FFF" style={{ marginLeft: 2 }} />}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

/* ══════════════════════════ PreviewVideoPlayer ═════════════════════════════ */
function PreviewVideoPlayer({ config, muted }) {
  const player = useVideoPlayer(config.uri, (p) => {
    p.loop = true;
    p.muted = !!muted;
    p.play();
  });
  // Sync mute state reactively
  useEffect(() => { try { player.muted = !!muted; } catch (_) {} }, [muted]);
  return (
    <View style={{ flex: 1, width: "100%", justifyContent: "center", alignItems: "center", paddingBottom: 60 }}>
      <VideoView
        player={player}
        style={{ width: "100%", height: "100%" }}
        allowsFullscreen={false}
      />
    </View>
  );
}

/* ══════════════════════════ FullScreenVideoModal ═══════════════════════════ */
function FullScreenVideoModal({ uri, onClose }) {
  const player = useVideoPlayer(uri, (player) => {
    player.loop = true;
    player.play();
  });

  if (!uri) return null;

  return (
    <Modal visible={!!uri} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.96)", justifyContent: "center", alignItems: "center" }}>
        <Pressable style={{ position: "absolute", top: 48, right: 18, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 20, padding: 8, zIndex: 100 }} onPress={() => { player.pause(); onClose(); }}>
          <Ionicons name="close" size={26} color="#FFF" />
        </Pressable>
        <VideoView
          player={player}
          style={{ width: "100%", height: "85%" }}
          allowsFullscreen
          allowsPictureInPicture
        />
      </View>
    </Modal>
  );
}

/* ══════════════════════════ Main Screen ════════════════════════════════════ */
export default function ConsultationDetailScreen({ route, navigation }) {
  const { consultationId, clientName, clientId } = route.params;
  const { isDark } = useContext(ThemeContext);
  const { token }  = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const tc  = isDark ? '#F8FAFC' : '#0F172A';
  const mt  = isDark ? '#94A3B8' : '#64748B';
  const sf  = isDark ? '#1E293B' : '#FFFFFF';
  const bd  = isDark ? '#334155' : '#E2E8F0';
  const ac  = '#3B82F6';
  const bg  = isDark ? '#0F172A' : '#F1F5F9';
  const myB = '#3B82F6';
  const thB = isDark ? '#1E293B' : '#FFFFFF';

  const [messages,   setMessages]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [inputText,  setInputText]  = useState('');
  const [socket,     setSocket]     = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [isOnline,   setIsOnline]   = useState(false);
  const [isTyping,   setIsTyping]   = useState(false);
  const [sending,    setSending]    = useState(false);
  const [imgViewer,  setImgViewer]  = useState(null);
  const [actionItem, setActionItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuOpen,   setMenuOpen]   = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [repReason,  setRepReason]  = useState('Harassment');
  const [repCustom,  setRepCustom]  = useState('');
  const [reporting,  setReporting]  = useState(false);
  const [preview,    setPreview]    = useState(null);
  const [vidViewer,  setVidViewer]  = useState(null);
  const [downloadingDoc, setDownloadingDoc] = useState(null);
  const [linkWarning,    setLinkWarning]    = useState(null);
  // Block / Unblock
  const [isBlocked,       setIsBlocked]       = useState(false); // I blocked them
  const [isBlockedByOther, setIsBlockedByOther] = useState(false); // They blocked me
  const [blockLoading,    setBlockLoading]    = useState(false);
  const [blockModalOpen,  setBlockModalOpen]  = useState(false);
  const [blockModalMode,  setBlockModalMode]  = useState('block'); // 'block' | 'unblock'

  const flatRef = useRef(null);
  const typT    = useRef(null);
  const dotA    = useRef(new Animated.Value(0)).current;
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Enable LayoutAnimation on Android + track keyboard height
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

  useEffect(() => {
    if (isTyping) {
      Animated.loop(Animated.sequence([
        Animated.timing(dotA, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(dotA, { toValue: 0, duration: 400, useNativeDriver: true }),
      ])).start();
    } else { dotA.stopAnimation(); }
  }, [isTyping]);

  const mark = async (type) => { try { await fetch(`${API_ORIGIN}/api/lawyer-consultations/${consultationId}/${type}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }); } catch (_) {} };

  const fetchBlockStatus = async () => {
    try {
      const r = await fetch(`${API_ORIGIN}/api/lawyer-consultations/${consultationId}/block-status`, { headers: { Authorization: `Bearer ${token}` } });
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
      const r = await fetch(`${API_ORIGIN}/api/lawyer-consultations/${consultationId}/${endpoint}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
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

  const fetchHistory = async () => {
    try {
      const res  = await fetch(`${API_ORIGIN}/api/lawyer-consultations/${consultationId}/messages`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (res.ok) { setMessages(data.data.messages || []); setTimeout(() => flatRef.current?.scrollToEnd({ animated: false }), 200); }
    } catch (_) {} finally { setLoading(false); }
  };

  useEffect(() => {
    let alive = true;
    fetchHistory();
    fetchBlockStatus();
    const sk = io(API_ORIGIN, { auth: { token }, transports: ['websocket'] });
    sk.on('connect', () => { sk.emit('join_chat', consultationId); if (clientId) sk.emit('check_online', { userId: clientId }); });
    sk.on('online_users',        ({ onlineUsers }) => { if (clientId && alive) setIsOnline(onlineUsers.includes(clientId)); });
    sk.on('user_online',         ({ userId: u }) => { if (u === clientId && alive) setIsOnline(true); });
    sk.on('user_offline',        ({ userId: u }) => { if (u === clientId && alive) setIsOnline(false); });
    sk.on('user_status',         ({ userId: u, isOnline: on }) => { if (u === clientId && alive) setIsOnline(on); });
    sk.on('new_consultation_message', (m) => { if (!alive) return; setMessages(p => p.find(x => x._id === m._id) ? p : [...p, m]); setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100); mark('read'); });
    sk.on('message_edited',      (u) => { if (alive) setMessages(p => p.map(m => m._id === u._id ? u : m)); });
    sk.on('message_deleted',     ({ messageId: id, deletedForEveryone: del }) => { if (!alive || !del) return; setMessages(p => p.map(m => m._id === id ? { ...m, deletedForEveryone: true, text: 'This message was deleted', attachments: [] } : m)); });
    sk.on('messages_read',       () => { if (alive) setMessages(p => p.map(m => m.senderModel === 'Lawyer' ? { ...m, isRead: true, isDelivered: true } : m)); });
    sk.on('messages_delivered',  () => { if (alive) setMessages(p => p.map(m => m.senderModel === 'Lawyer' ? { ...m, isDelivered: true } : m)); });
    sk.on('user_typing',         ({ userId: u }) => { if (u === clientId && alive) setIsTyping(true); });
    sk.on('user_stopped_typing', ({ userId: u }) => { if (u === clientId && alive) setIsTyping(false); });
    setSocket(sk);
    mark('delivered'); mark('read');
    return () => { alive = false; sk.disconnect(); clearTimeout(typT.current); };
  }, [consultationId, token]);

  const handleTyping = (t) => {
    setInputText(t);
    socket?.emit('typing', { chatId: consultationId });
    clearTimeout(typT.current);
    typT.current = setTimeout(() => socket?.emit('stop_typing', { chatId: consultationId }), 1500);
  };

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;
    setInputText(''); setSending(true);
    socket?.emit('stop_typing', { chatId: consultationId });
    try {
      let url = `${API_ORIGIN}/api/lawyer-consultations/${consultationId}/message`, method = 'POST';
      const body = { text: trimmed };
      if (editingMsg) { url = `${API_ORIGIN}/api/lawyer-consultations/message/${editingMsg._id}`; method = 'PATCH'; }
      else if (replyingTo) { body.replyToId = replyingTo._id; }
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      const j = await r.json();
      if (r.ok) {
        if (editingMsg) setMessages(p => p.map(m => m._id === j.data.message._id ? j.data.message : m));
        else setMessages(p => p.find(m => m._id === j.data.message._id) ? p : [...p, j.data.message]);
        setReplyingTo(null); setEditingMsg(null);
        setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
      }
    } catch (_) {} finally { setSending(false); }
  };

  const pickImg = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return Alert.alert('Permission needed', 'Allow media access to share photos.');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.88 });
    if (!r.canceled && r.assets?.length) {
      const a = r.assets[0];
      setPreview({ uri: a.uri, fileName: `photo_${Date.now()}.${a.uri.split('.').pop() || 'jpg'}`, mimeType: a.mimeType || 'image/jpeg', fileSize: a.fileSize, type: 'image' });
    }
  };
  const pickVid = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return Alert.alert('Permission needed', 'Allow media access to share videos.');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Videos, quality: 1, allowsEditing: true });
    if (!r.canceled && r.assets?.length) {
      const a = r.assets[0];
      setPreview({ uri: a.uri, fileName: `video_${Date.now()}.${a.uri.split('.').pop() || 'mp4'}`, mimeType: a.mimeType || 'video/mp4', fileSize: a.fileSize, type: 'video' });
    }
  };
  const pickDoc = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (!r.canceled && r.assets?.length) {
      const a = r.assets[0];
      setPreview({ uri: a.uri, fileName: a.name || 'document', mimeType: a.mimeType || 'application/octet-stream', fileSize: a.size, type: 'document' });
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

  const sendAttachment = async (caption, muted) => {
    if (!preview) return;
    const cfg = preview; setPreview(null);
    setSending(true);
    try {
      const form = new FormData();
      form.append('file', { uri: cfg.uri, name: cfg.fileName, type: cfg.mimeType });
      if (caption) form.append('caption', caption);
      if (muted !== undefined) form.append('muted', String(muted));
      const res  = await fetch(`${API_ORIGIN}/api/lawyer-consultations/${consultationId}/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Upload failed');
      setMessages(p => p.find(m => m._id === data.data.message._id) ? p : [...p, data.data.message]);
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e) { Alert.alert('Upload Error', e.message); }
    finally { setSending(false); }
  };

  const deleteMsg = async (id, scope) => {
    try {
      const r = await fetch(`${API_ORIGIN}/api/lawyer-consultations/message/${id}?scope=${scope}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const d = await r.json();
      if (d.success) {
        if (scope === 'everyone') setMessages(p => p.map(m => m._id === id ? { ...m, deletedForEveryone: true, text: 'This message was deleted', attachments: [] } : m));
        else setMessages(p => p.filter(m => m._id !== id));
      }
    } catch (_) {}
  };

  const ticks = (item) => {
    if (item.senderModel !== 'Lawyer') return null;
    if (item.isRead)      return <Ionicons name="checkmark-done" size={13} color="#3BBBFF" style={{ marginLeft: 2 }} />;
    if (item.isDelivered) return <Ionicons name="checkmark-done" size={13} color="rgba(255,255,255,0.6)" style={{ marginLeft: 2 }} />;
    return <Ionicons name="checkmark" size={13} color="rgba(255,255,255,0.4)" style={{ marginLeft: 2 }} />;
  };

  const submitUserReport = async () => {
    if (repReason === 'Other' && !repCustom.trim()) {
      Alert.alert('Error', 'Please specify a reason');
      return;
    }
    setReporting(true);
    try {
      const res = await fetch(`${API_ORIGIN}/api/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          reportedId: clientId,
          reportedModel: 'User',
          reason: repReason === 'Other' ? `Other: ${repCustom}` : repReason,
          description: `Reported from Consultation chat: ${consultationId}`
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

  /* ── renderMessage ── */
  const renderMessage = ({ item, index }) => {
    const isMe  = item.senderModel === 'Lawyer';
    const rTo   = item.replyTo;
    const time  = new Date(item.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const showAv = !isMe && (index === 0 || messages[index - 1]?.senderModel === 'Lawyer');
    const onLP  = () => setActionItem(item);

    if (item.deletedForEveryone) return (
      <View style={[ms.row, isMe ? ms.rR : ms.rL]}>
        {!isMe && <View style={ms.av} />}
        <View style={[ms.delBox, { borderColor: bd }]}>
          <Ionicons name="ban-outline" size={13} color={mt} style={{ marginRight: 5 }} />
          <Text style={{ color: mt, fontSize: 13, fontStyle: 'italic' }}>This message was deleted</Text>
        </View>
      </View>
    );

    const imgA = (item.attachments || []).filter(isImg);
    const vidA = (item.attachments || []).filter(isVid);
    const docA = (item.attachments || []).filter(a => !isImg(a) && !isVid(a));
    const cap  = item.text?.replace(/^Shared file:.*$/, '').trim();
    const hasMedia = imgA.length > 0 || vidA.length > 0;
    const hasTxt   = !!cap || docA.length > 0 || !!rTo;
    const showOverlay = hasMedia && !cap && docA.length === 0 && !rTo;

    return (
      <SwipeableRow ac={ac} onSwipe={() => setReplyingTo(item)}>
        <View style={[ms.row, isMe ? ms.rR : ms.rL]}>
          {!isMe && (
            <View style={[ms.av, { opacity: showAv ? 1 : 0 }]}>
              {route.params.clientPhotoUrl ? (
                <Image source={{ uri: route.params.clientPhotoUrl.startsWith('http') ? route.params.clientPhotoUrl : `${API_ORIGIN}/${route.params.clientPhotoUrl}`.replace(/([^:]\/)\/+/g, "$1") }} style={ms.avImg} />
              ) : (
                <LinearGradient colors={['#3B82F6', '#2563EB']} style={ms.avGrad}>
                  <Text style={ms.avTxt}>{clientName?.charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              )}
            </View>
          )}

          <View style={[ms.bubble,
            hasMedia ? { width: IMG_W, padding: 0 } : {},
            !hasMedia && docA.length > 0 ? { minWidth: Math.min(SW * 0.65, 250) } : {},
            isMe ? { backgroundColor: myB, borderBottomRightRadius: 4 } : { backgroundColor: thB, borderBottomLeftRadius: 4, borderColor: bd, borderWidth: 1 }
          ]}>
            {rTo && (
              <TouchableOpacity activeOpacity={0.9} delayLongPress={360} onLongPress={onLP}
                style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4 }}>
                <View style={[ms.replyQ, { backgroundColor: isMe ? 'rgba(255,255,255,0.15)' : bg, borderLeftColor: ac }]}>
                  <Text style={[ms.replySd, { color: isMe ? '#FFF' : ac }]}>{rTo.senderModel === 'Lawyer' ? 'You' : clientName}</Text>
                  <Text style={[ms.replyTx, { color: isMe ? 'rgba(255,255,255,0.7)' : mt }]} numberOfLines={2}>{rTo.text || '📎 Attachment'}</Text>
                </View>
              </TouchableOpacity>
            )}

            {imgA.map((att, i) => (
              <TouchableOpacity key={`i${i}`} onPress={() => setImgViewer(att.url)} onLongPress={onLP} delayLongPress={360} activeOpacity={0.95}>
                <Image source={{ uri: att.url }} style={{ width: IMG_W, height: IMG_H }} resizeMode="cover" />
              </TouchableOpacity>
            ))}

            {vidA.map((att, i) => (
              <TouchableOpacity key={`v${i}`} onPress={() => setVidViewer(att.url)} onLongPress={onLP} delayLongPress={360} activeOpacity={0.95}>
                <View style={{ width: IMG_W, height: IMG_H, backgroundColor: '#0A0F1E', alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.45)' }}>
                    <Ionicons name="play" size={28} color="#FFF" style={{ marginLeft: 3 }} />
                  </View>
                  <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 10, paddingHorizontal: 16 }} numberOfLines={1}>{att.fileName}</Text>
                </View>
              </TouchableOpacity>
            ))}

            {showOverlay && (
              <View style={ms.mediaOverlay}>
                <Text style={ms.oTime}>{time}</Text>
                {isMe && <Ionicons name={item.isRead ? 'checkmark-done' : item.isDelivered ? 'checkmark-done' : 'checkmark'} size={11} color={item.isRead ? '#3BBBFF' : 'rgba(255,255,255,0.9)'} style={{ marginLeft: 2 }} />}
              </View>
            )}

            {/* Documents first (WhatsApp style) — caption below */}
            {docA.length > 0 && (
              <TouchableOpacity activeOpacity={0.9} delayLongPress={360} onLongPress={onLP}
                style={{ paddingHorizontal: 8, paddingTop: (hasMedia || rTo) ? 6 : 8, paddingBottom: cap ? 0 : 4 }}>
                {docA.map((att, i) => {
                  const dm = getDocMeta(att.fileName);
                  return (
                    <TouchableOpacity
                      key={`d${i}`}
                      onPress={() => downloadAndOpenDoc(att, item._id)}
                      onLongPress={onLP} delayLongPress={360}
                      activeOpacity={0.85}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: isMe ? 'rgba(0,0,0,0.2)' : isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.05)',
                        borderRadius: 14,
                        padding: 11,
                        marginTop: i > 0 ? 6 : 0,
                      }}>
                      {/* Icon circle */}
                      <View style={{
                        width: 44, height: 44, borderRadius: 12,
                        backgroundColor: isMe ? 'rgba(255,255,255,0.18)' : dm.color + '22',
                        alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}>
                        <Ionicons name={dm.icon} size={24} color={isMe ? '#FFF' : dm.color} />
                      </View>
                      {/* File info */}
                      <View style={{ flex: 1, marginHorizontal: 10 }}>
                        <Text style={{ color: isMe ? '#FFF' : tc, fontSize: 13, fontWeight: '700', lineHeight: 18 }} numberOfLines={2}>
                          {att.fileName}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 }}>
                          <View style={{ backgroundColor: isMe ? 'rgba(255,255,255,0.22)' : dm.color + '28', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
                            <Text style={{ color: isMe ? '#FFF' : dm.color, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 }}>{dm.label}</Text>
                          </View>
                          {att.fileSize && (
                            <Text style={{ color: isMe ? 'rgba(255,255,255,0.55)' : mt, fontSize: 11 }}>
                              {att.fileSize >= 1024 * 1024 ? `${(att.fileSize / (1024*1024)).toFixed(1)} MB` : `${(att.fileSize / 1024).toFixed(1)} KB`}
                            </Text>
                          )}
                        </View>
                      </View>
                      {/* Download button */}
                      <View style={{
                        width: 34, height: 34, borderRadius: 17,
                        backgroundColor: isMe ? 'rgba(255,255,255,0.15)' : dm.color + '18',
                        alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}>
                        {downloadingDoc === item._id
                          ? <ActivityIndicator size="small" color={isMe ? '#FFF' : dm.color} />
                          : <Ionicons name="download-outline" size={18} color={isMe ? 'rgba(255,255,255,0.85)' : dm.color} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </TouchableOpacity>
            )}

            {/* Caption BELOW the doc (like WhatsApp) + plain text messages */}
            {(!!cap || (!!rTo && docA.length === 0)) && (
              <TouchableOpacity activeOpacity={0.9} delayLongPress={360} onLongPress={onLP}
                style={{ paddingHorizontal: 10, paddingTop: docA.length > 0 ? 5 : (hasMedia ? 5 : 8), paddingBottom: 0 }}>
                {!!cap && renderTextWithLinks(cap, isMe, tc, ms, setLinkWarning)}
              </TouchableOpacity>
            )}

            {!showOverlay && (
              <TouchableOpacity activeOpacity={0.9} delayLongPress={360} onLongPress={onLP}
                style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, paddingTop: 3, paddingBottom: 6, gap: 2 }}>
                {item.isEdited && <Text style={{ fontSize: 10, fontStyle: 'italic', color: isMe ? 'rgba(255,255,255,0.5)' : mt }}>edited </Text>}
                <Text style={{ fontSize: 11, color: isMe ? 'rgba(255,255,255,0.6)' : mt }}>{time}</Text>
                {ticks(item)}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </SwipeableRow>
    );
  };

  const TypingInd = () => (
    <View style={[ms.row, ms.rL]}>
      <View style={ms.av}>
        <LinearGradient colors={['#3B82F6', '#2563EB']} style={ms.avGrad}>
          <Text style={ms.avTxt}>{clientName?.charAt(0).toUpperCase()}</Text>
        </LinearGradient>
      </View>
      <View style={[ms.typBubble, { backgroundColor: thB, borderColor: bd }]}>
        {[0,1,2].map(i => <Animated.View key={i} style={[ms.typDot, { backgroundColor: mt, opacity: dotA }]} />)}
      </View>
    </View>
  );

  return (
    <View style={[ms.root, { backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />

      <FilePickerModal visible={pickerOpen} isDark={isDark} surface={sf} textColor={tc} muted={mt} insets={insets}
        onPickImg={pickImg} onPickVid={pickVid} onPickDoc={pickDoc} onClose={() => setPickerOpen(false)} />

      <LinkWarningModal visible={!!linkWarning} link={linkWarning} isDark={isDark} surface={sf} textColor={tc} muted={mt} insets={insets}
        onClose={() => setLinkWarning(null)}
        onProceed={() => {
          if (linkWarning) {
            const f = linkWarning.match(/^https?:\/\//i) ? linkWarning : `https://${linkWarning}`;
            Linking.openURL(f).catch(() => Alert.alert("Error", "Could not open link"));
            setLinkWarning(null);
          }
        }} />

      <DeleteModal visible={!!deleteItem} isDark={isDark} surface={sf} textColor={tc} muted={mt} insets={insets}
        isMyMsg={deleteItem?.senderModel === 'Lawyer'}
        onClose={() => setDeleteItem(null)}
        onEveryone={() => { const id = deleteItem?._id; setDeleteItem(null); deleteMsg(id, 'everyone'); }}
        onForMe={() => { const id = deleteItem?._id; setDeleteItem(null); deleteMsg(id, 'me'); }}
      />

      <ActionSheet visible={!!actionItem} item={actionItem} isMyMsg={actionItem?.senderModel === 'Lawyer'}
        isDark={isDark} textColor={tc} muted={mt} surface={sf} accent={ac} insets={insets}
        onClose={() => setActionItem(null)}
        onReply={() => { setReplyingTo(actionItem); setActionItem(null); }}
        onEdit={() => { setEditingMsg(actionItem); setInputText(actionItem?.text || ''); setActionItem(null); }}
        onDelete={() => { const i = actionItem; setActionItem(null); setTimeout(() => setDeleteItem(i), 220); }}
      />

      <AttachPreview config={preview} ac={ac} insets={insets} onSend={sendAttachment} onCancel={() => setPreview(null)} />

      <Modal visible={!!imgViewer} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setImgViewer(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.96)', justifyContent: 'center', alignItems: 'center' }}>
          <Pressable style={{ position: 'absolute', top: 48, right: 18, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 20, padding: 8, zIndex: 100 }} onPress={() => setImgViewer(null)}>
            <Ionicons name="close" size={26} color="#FFF" />
          </Pressable>
          <Image source={{ uri: imgViewer }} style={{ width: '100%', height: '85%' }} resizeMode="contain" />
        </View>
      </Modal>

      {/* Fullscreen video viewer */}
      <FullScreenVideoModal uri={vidViewer} onClose={() => setVidViewer(null)} />


      <View style={{ flex: 1 }}>
        <View style={[ms.header, { backgroundColor: sf, borderBottomColor: bd, paddingTop: insets.top }]}>
          <TouchableOpacity style={ms.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={tc} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }} 
            onPress={() => { if (route.params.clientPhotoUrl) setImgViewer(route.params.clientPhotoUrl.startsWith('http') ? route.params.clientPhotoUrl : `${API_ORIGIN}/${route.params.clientPhotoUrl}`.replace(/([^:]\/)\/+/g, "$1")); }}
            activeOpacity={0.8}
          >
            <View style={ms.hAvWrap}>
              {route.params.clientPhotoUrl ? (
                <Image source={{ uri: route.params.clientPhotoUrl.startsWith('http') ? route.params.clientPhotoUrl : `${API_ORIGIN}/${route.params.clientPhotoUrl}`.replace(/([^:]\/)\/+/g, "$1") }} style={ms.hAvImg} />
              ) : (
                <LinearGradient colors={['#3B82F6', '#2563EB']} style={ms.hAvGrad}>
                  <Text style={ms.hAvTxt}>{clientName?.charAt(0).toUpperCase()}</Text>
                </LinearGradient>
              )}
              {isOnline && <View style={ms.onlineDot} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[ms.hName, { color: tc }]} numberOfLines={1}>{clientName}</Text>
              <Text style={{ color: isOnline ? '#3B82F6' : mt, fontSize: 12, marginTop: 1 }}>{isTyping ? 'typing…' : isOnline ? 'online' : 'offline'}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={ms.menuBtn} onPress={() => setMenuOpen(true)}>
            <Ionicons name="ellipsis-vertical" size={22} color={tc} />
          </TouchableOpacity>
        </View>

        {/* Meatball Menu Modal */}
        <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
          <Pressable style={styles.menuOverlay} onPress={() => setMenuOpen(false)}>
            <View style={[styles.menuContent, { backgroundColor: sf, borderColor: bd }]}>
              <TouchableOpacity style={styles.menuItem} onPress={() => { setMenuOpen(false); navigation.navigate('UserProfile', { userId: clientId }); }}>
                <Ionicons name="person-outline" size={20} color={tc} />
                <Text style={[styles.menuItemTxt, { color: tc }]} numberOfLines={1}>View Profile</Text>
              </TouchableOpacity>
              <View style={[styles.menuSep, { backgroundColor: bd }]} />
              <TouchableOpacity style={styles.menuItem} onPress={() => {
                setMenuOpen(false);
                setBlockModalMode(isBlocked ? 'unblock' : 'block');
                setBlockModalOpen(true);
              }}>
                <Ionicons name={isBlocked ? 'lock-open-outline' : 'ban-outline'} size={20} color={isBlocked ? '#F59E0B' : '#EF4444'} />
                <Text style={[styles.menuItemTxt, { color: isBlocked ? '#F59E0B' : '#EF4444' }]} numberOfLines={1}>
                  {isBlocked ? `Unblock ${clientName}` : `Block ${clientName}`}
                </Text>
              </TouchableOpacity>
              <View style={[styles.menuSep, { backgroundColor: bd }]} />
              <TouchableOpacity style={styles.menuItem} onPress={() => { setMenuOpen(false); setReportOpen(true); }}>
                <Ionicons name="flag-outline" size={20} color="#EF4444" />
                <Text style={[styles.menuItemTxt, { color: "#EF4444" }]} numberOfLines={1}>Report User</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Modal>

        {/* Report Modal */}
        <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
          <View style={styles.reportOverlay}>
            <View style={[styles.reportContent, { backgroundColor: sf }]}>
              <View style={styles.reportHeader}>
                <Text style={[styles.reportTitle, { color: tc }]}>Report User</Text>
                <TouchableOpacity onPress={() => setReportOpen(false)}>
                  <Ionicons name="close" size={24} color={mt} />
                </TouchableOpacity>
              </View>
              
              <Text style={[styles.reportSub, { color: mt }]}>Why are you reporting this user?</Text>
              
              <View style={styles.reasonList}>
                {['Harassment', 'Spam', 'Misleading', 'Unprofessional', 'Fake Profile', 'Other'].map(r => (
                  <TouchableOpacity key={r} style={[styles.reasonItem, { borderBottomColor: bd }]} onPress={() => setRepReason(r)}>
                    <Text style={[styles.reasonTxt, { color: tc, fontWeight: repReason === r ? '700' : '400' }]}>{r}</Text>
                    {repReason === r && <Ionicons name="checkmark-circle" size={20} color={ac} />}
                  </TouchableOpacity>
                ))}
              </View>

              {repReason === 'Other' && (
                <TextInput
                  style={[styles.repInp, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', color: tc, borderColor: bd }]}
                  placeholder="Tell us more..."
                  placeholderTextColor={mt}
                  value={repCustom}
                  onChangeText={setRepCustom}
                  multiline
                />
              )}

              <TouchableOpacity style={[styles.subBtn, { backgroundColor: '#EF4444' }]} onPress={submitUserReport} disabled={reporting}>
                {reporting ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.subBtnTxt}>Submit Report</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>


        {loading
          ? <View style={ms.loading}><ActivityIndicator size="large" color={ac} /></View>
          : <FlatList ref={flatRef} data={messages} keyExtractor={(m, i) => m._id || String(i)}
              renderItem={renderMessage} contentContainerStyle={ms.listPad}
              onContentSizeChange={() => flatRef.current?.scrollToEnd({ animated: true })}
              ListFooterComponent={isTyping ? <TypingInd /> : null}
              keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} />
        }

        {/* Block Banner */}
        {(isBlocked || isBlockedByOther) && (
          <View style={[styles.blockBanner, { backgroundColor: isBlocked ? '#F59E0B18' : '#6B728018', borderBottomColor: isBlocked ? '#F59E0B40' : '#6B728040' }]}>
            <Ionicons name={isBlocked ? 'ban-outline' : 'lock-closed-outline'} size={15} color={isBlocked ? '#F59E0B' : mt} style={{ marginRight: 8 }} />
            <Text style={[styles.blockBannerTxt, { color: isBlocked ? '#F59E0B' : mt }]}>
              {isBlocked
                ? `You blocked ${clientName}. Tap ⋮ menu to unblock.`
                : `You can't send messages to ${clientName}.`}
            </Text>
          </View>
        )}

        <View style={[ms.inputWrap, { backgroundColor: sf, borderTopColor: bd, paddingBottom: keyboardHeight > 0 ? keyboardHeight + (Platform.OS === 'android' ? 10 : 0) : Math.max(insets.bottom, 10) }]}>
          {(replyingTo || editingMsg) && (
            <View style={[ms.preBar, { backgroundColor: isDark ? '#0F172A' : '#F0FFF8', borderLeftColor: ac }]}>
              <View style={{ flex: 1 }}>
                <Text style={[ms.preTitle, { color: ac }]}>{editingMsg ? '✏  Editing' : `↩  ${replyingTo.senderModel === 'Lawyer' ? 'You' : clientName}`}</Text>
                <Text style={[ms.preTxt, { color: mt }]} numberOfLines={1}>{(editingMsg || replyingTo).text || '📎 Attachment'}</Text>
              </View>
              <TouchableOpacity onPress={() => { setReplyingTo(null); setEditingMsg(null); setInputText(''); }}>
                <Ionicons name="close-circle" size={20} color={mt} />
              </TouchableOpacity>
            </View>
          )}
          <View style={ms.inputRow}>
            <TouchableOpacity onPress={() => setPickerOpen(true)} style={ms.attBtn} disabled={sending || isBlocked || isBlockedByOther}>
              <Ionicons name="attach" size={24} color={(sending || isBlocked || isBlockedByOther) ? mt + '40' : mt} />
            </TouchableOpacity>
            <TextInput
              style={[ms.input, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', color: tc, opacity: (isBlocked || isBlockedByOther) ? 0.5 : 1 }]}
              placeholder={isBlocked ? 'Unblock to send messages' : isBlockedByOther ? 'Cannot send messages' : (editingMsg ? 'Edit message…' : 'Message…')}
              placeholderTextColor={mt}
              value={editingMsg ? (inputText || editingMsg.text) : inputText}
              onChangeText={handleTyping} multiline maxLength={4000}
              editable={!isBlocked && !isBlockedByOther}
            />
            <TouchableOpacity onPress={handleSend} disabled={(!inputText.trim() && !editingMsg) || sending || isBlocked || isBlockedByOther}
              style={[ms.sendBtn, { opacity: (inputText.trim() || editingMsg) && !sending && !isBlocked && !isBlockedByOther ? 1 : 0.4 }]}>
              <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={ms.sendGrad}>
                {sending ? <ActivityIndicator size="small" color="#FFF" />
                  : <Ionicons name={editingMsg ? 'checkmark' : 'send'} size={18} color="#FFF" style={{ marginLeft: editingMsg ? 0 : 3 }} />}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Block Confirmation Modal */}
      <Modal visible={blockModalOpen} transparent animationType="none" onRequestClose={() => setBlockModalOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]}>
            <Pressable style={{ flex: 1 }} onPress={() => setBlockModalOpen(false)} />
          </Animated.View>
          <View style={[styles.blockCard, { backgroundColor: sf }]}>
            <TouchableOpacity onPress={() => setBlockModalOpen(false)} style={[styles.blockXBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
              <Ionicons name="close" size={18} color={mt} />
            </TouchableOpacity>
            <View style={[styles.blockIconWrap, { backgroundColor: blockModalMode === 'block' ? '#FEE2E2' : '#FEF3C7' }]}>
              <Ionicons name={blockModalMode === 'block' ? 'ban' : 'lock-open'} size={36} color={blockModalMode === 'block' ? '#EF4444' : '#F59E0B'} />
            </View>
            <Text style={[styles.blockTitle, { color: tc }]}>
              {blockModalMode === 'block' ? `Block ${clientName}?` : `Unblock ${clientName}?`}
            </Text>
            <Text style={[styles.blockSub, { color: mt }]}>
              {blockModalMode === 'block'
                ? `${clientName} won't be able to send you messages until you unblock them.`
                : `${clientName} will be able to send you messages again.`}
            </Text>
            <TouchableOpacity
              onPress={handleBlock}
              disabled={blockLoading}
              style={[styles.blockConfirmBtn, { backgroundColor: blockModalMode === 'block' ? '#EF4444' : '#F59E0B' }]}
            >
              {blockLoading
                ? <ActivityIndicator size="small" color="#FFF" />
                : <Text style={styles.blockConfirmTxt}>{blockModalMode === 'block' ? 'Block' : 'Unblock'}</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setBlockModalOpen(false)} style={styles.blockCancelBtn}>
              <Text style={[styles.blockCancelTxt, { color: mt }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const ms = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listPad: { paddingHorizontal: 10, paddingTop: 12, paddingBottom: 12 },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, zIndex: 10 },
  backBtn: { padding: 8, marginRight: 4 },
  hAvWrap: { position: 'relative', marginRight: 10 },
  hAvGrad: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  hAvTxt:  { color: '#FFF', fontSize: 18, fontWeight: '700' },
  hAvImg:  { width: 42, height: 42, borderRadius: 21 },
  hName:   { fontSize: 16, fontWeight: '700' },
  onlineDot: { position: 'absolute', bottom: 1, right: 1, width: 11, height: 11, borderRadius: 6, backgroundColor: '#3B82F6', borderWidth: 2, borderColor: '#FFF' },

  row:   { flexDirection: 'row', marginBottom: 4, alignItems: 'flex-end' },
  rR:    { justifyContent: 'flex-end' },
  rL:    { justifyContent: 'flex-start' },
  av:    { width: 30, height: 30, marginRight: 5, marginBottom: 2 },
  avImg: { width: 30, height: 30, borderRadius: 15 },
  avGrad:{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avTxt: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  delBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1 },

  bubble: { borderRadius: 18, overflow: 'hidden', maxWidth: '78%' },
  replyQ: { borderRadius: 8, borderLeftWidth: 3, padding: 7, marginBottom: 2, overflow: 'hidden' },
  replySd:{ fontSize: 11, fontWeight: '700', marginBottom: 1 },
  replyTx:{ fontSize: 12, lineHeight: 17 },
  txt:    { fontSize: 15, lineHeight: 21 },

  mediaOverlay: { position: 'absolute', bottom: 6, right: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 10, paddingHorizontal: 5, paddingVertical: 2 },
  oTime: { color: '#FFF', fontSize: 10, fontWeight: '600' },

  docCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 10, marginTop: 6, overflow: 'hidden', minHeight: 58 },
  docIco:  { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  typBubble: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, borderBottomLeftRadius: 4, borderWidth: 1, gap: 4 },
  typDot:    { width: 7, height: 7, borderRadius: 4 },

  inputWrap: { borderTopWidth: StyleSheet.hairlineWidth, },
  preBar:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9, borderLeftWidth: 3, marginHorizontal: 10, marginTop: 8, borderRadius: 8 },
  preTitle:  { fontSize: 12, fontWeight: '700' },
  preTxt:    { fontSize: 12, marginTop: 1 },
  inputRow:  { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 6, paddingTop: 8, gap: 5 },
  attBtn:    { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  input:     { flex: 1, borderRadius: 24, paddingHorizontal: 16, paddingVertical: Platform.OS === "ios" ? 11 : 9, fontSize: 15, maxHeight: 120, minHeight: 44 },
  sendBtn:   { marginLeft: 4, marginBottom: 2 },
  sendGrad:  { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  menuBtn:   { padding: 8, marginLeft: 4 },
});

const styles = StyleSheet.create({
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

  // Block confirmation modal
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
