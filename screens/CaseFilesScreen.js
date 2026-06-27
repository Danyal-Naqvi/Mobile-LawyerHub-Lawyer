import React, { useContext, useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Dimensions, Alert, TextInput, Modal, ActivityIndicator,
  StatusBar, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Animatable from 'react-native-animatable';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as VideoThumbnails from 'expo-video-thumbnails';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { VideoView, useVideoPlayer } from 'expo-video';
import ImageViewer from 'react-native-image-zoom-viewer';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

const { width, height } = Dimensions.get('window');
const STORAGE_KEY = '@case_files_v2';
const GRID_COLS   = 3;
const ITEM_SIZE   = (width - 48 - 16) / GRID_COLS;

// Blue palette matching bottom-nav active icon
const BLUE  = '#3B82F6';
const BLUE2 = '#2563EB';

// ─── Helpers ────────────────────────────────────────────────────────────────

function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

function formatBytes(b) {
  if (!b) return '';
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}
function formatDate(ts) {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function fileIcon(type) {
  if (!type) return { name: 'document-outline', color: '#64748B' };
  if (type.includes('pdf'))   return { name: 'document-text', color: '#EF4444' };
  if (type.includes('image')) return { name: 'image',         color: BLUE };
  if (type.includes('video')) return { name: 'videocam',      color: '#8B5CF6' };
  if (type.includes('audio')) return { name: 'musical-notes', color: '#F59E0B' };
  if (type.includes('word') || type.includes('doc'))           return { name: 'document-text', color: BLUE2 };
  if (type.includes('sheet') || type.includes('excel') || type.includes('xlsx')) return { name: 'grid', color: '#059669' };
  return { name: 'document-outline', color: '#64748B' };
}

// ─── Video Player Sub-component (own hook scope) ─────────────────────────────

function VideoPlayerModal({ uri, onClose }) {
  const player = useVideoPlayer(uri, p => { p.loop = false; p.play(); });
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.viewerBg}>
        <TouchableOpacity style={styles.viewerClose} onPress={onClose}>
          <Ionicons name="close" size={28} color="#FFF" />
        </TouchableOpacity>
        <VideoView
          player={player}
          style={styles.videoViewer}
          allowsFullscreen
          allowsPictureInPicture
          contentFit="contain"
        />
      </View>
    </Modal>
  );
}

// ─── Dynamic Video Thumbnail ───────────────────────────────────────────────────

const DynamicVideoThumbnail = ({ item, style, iconName, iconSize }) => {
  const [thumb, setThumb] = useState(item.thumbnailUri);

  useEffect(() => {
    if (!thumb && item.uri) {
      if (item.uri.includes('res.cloudinary.com')) {
        const parts = item.uri.split('.');
        parts[parts.length - 1] = 'jpg';
        setThumb(parts.join('.'));
      } else if (item.uri.startsWith('file://') || item.uri.startsWith('/')) {
        VideoThumbnails.getThumbnailAsync(item.uri, { time: 1000 })
          .then(({ uri }) => setThumb(uri))
          .catch(() => {});
      }
    }
  }, [item.uri, thumb]);

  return (
    <View style={[style, { backgroundColor: '#1E1B4B', overflow: 'hidden' }]}>
      {thumb ? <Image source={{ uri: thumb }} style={[StyleSheet.absoluteFill, { opacity: 0.6 }]} resizeMode="cover" /> : null}
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Ionicons name={iconName} size={iconSize} color="#FFF" />
      </View>
    </View>
  );
};

// ─── Main Component ──────────────────────────────────────────────────────────

export default function CaseFilesScreen() {
  const { isDark } = useContext(ThemeContext);
  const { token }  = useContext(AuthContext);

  // Theme tokens — Blue scheme
  const bg        = isDark ? '#0F172A' : '#F8FAFC';
  const surface   = isDark ? '#1E293B' : '#FFFFFF';
  const surface2  = isDark ? '#0F172A' : '#F1F5F9';
  const border    = isDark ? '#334155' : '#E2E8F0';
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted     = isDark ? '#94A3B8' : '#64748B';
  const accent    = BLUE;

  // ─── File tree state ──────────────────────────────────────────────────────
  const [tree, setTree]           = useState({ id: 'root', name: 'root', type: 'folder', children: [], createdAt: Date.now() });
  const [pathStack, setPathStack] = useState([]);
  const [viewMode, setViewMode]   = useState('grid');
  const [search, setSearch]       = useState('');
  const [loading, setLoading]     = useState(true);
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing]     = useState(false);

  // Modals
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showAddMenu, setShowAddMenu]     = useState(false);
  const [showRename, setShowRename]       = useState(false);
  const [renameTarget, setRenameTarget]   = useState(null);
  const [renameVal, setRenameVal]         = useState('');
  const [selected, setSelected]           = useState(null);

  // Viewers
  const [imageViewer, setImageViewer] = useState(null);
  const [videoViewer, setVideoViewer] = useState(null);

  // ─── Persistence ──────────────────────────────────────────────────────────

  const saveTree = async (t) => {
    try { await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(t)); }
    catch (e) { console.warn('save error', e); }
  };

  const loadTree = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      let localTree = raw ? JSON.parse(raw) : null;
      
      if (token && (!localTree || !localTree.children || localTree.children.length === 0)) {
        setSyncing(true);
        try {
          const res = await fetch(`${API_ORIGIN}/case-files`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          const data = await res.json();
          if (data.success && data.data && data.data.length > 0) {
            const nodes = data.data;
            const map = {};
            nodes.forEach(n => {
              map[n.clientId] = {
                id: n.clientId,
                name: n.name,
                type: n.type,
                uri: n.fileUrl || '',
                size: n.size || 0,
                createdAt: new Date(n.createdAt).getTime() || Date.now(),
                children: n.type === 'folder' ? [] : undefined
              };
            });
            
            const newTree = { id: 'root', name: 'Root', type: 'folder', children: [] };
            
            nodes.forEach(n => {
              if (n.parentClientId && map[n.parentClientId]) {
                map[n.parentClientId].children.push(map[n.clientId]);
              } else {
                newTree.children.push(map[n.clientId]);
              }
            });
            
            localTree = newTree;
            await saveTree(localTree);
          }
        } catch (err) {
          console.warn('Cloud restore error', err);
        }
        setSyncing(false);
      }
      
      if (localTree) setTree(localTree);
    } catch (e) { console.warn('load error', e); }
    setLoading(false);
  };

  useFocusEffect(useCallback(() => { loadTree(); }, [token]));

  // ─── Cloud sync ───────────────────────────────────────────────────────────

  const uploadFileToCloud = async (clientId, parentClientId, name, mimeType, localUri) => {
    if (!token) return null;
    try {
      const formData = new FormData();
      formData.append('clientId', clientId);
      formData.append('parentClientId', parentClientId || '');
      formData.append('name', name);
      formData.append('mimeType', mimeType);
      formData.append('file', { uri: localUri, name, type: mimeType });
      const res = await fetch(`${API_ORIGIN}/case-files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      return data?.data?.fileUrl || null;
    } catch (e) { console.warn('Cloud upload error', e); return null; }
  };

  const createFolderOnCloud = async (clientId, parentClientId, name) => {
    if (!token) return;
    try {
      await fetch(`${API_ORIGIN}/case-files/folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ clientId, parentClientId: parentClientId || null, name }),
      });
    } catch (e) { console.warn('Cloud folder error', e); }
  };

  const renameOnCloud = async (clientId, name) => {
    if (!token) return;
    try {
      await fetch(`${API_ORIGIN}/case-files/${clientId}/rename`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name }),
      });
    } catch (e) { console.warn('Cloud rename error', e); }
  };

  const deleteOnCloud = async (clientId) => {
    if (!token) return;
    try {
      await fetch(`${API_ORIGIN}/case-files/${clientId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (e) { console.warn('Cloud delete error', e); }
  };

  // ─── Tree Helpers ─────────────────────────────────────────────────────────

  const getCurrentFolder = (root, stack) => {
    let node = root;
    for (const id of stack) { node = (node.children || []).find(c => c.id === id); if (!node) return root; }
    return node;
  };
  const currentFolder = getCurrentFolder(tree, pathStack);

  const updateNode = (root, targetId, fn) => {
    if (root.id === targetId) return fn(root);
    if (!root.children) return root;
    return { ...root, children: root.children.map(c => updateNode(c, targetId, fn)) };
  };

  const deleteNodeFromTree = (root, id) => {
    if (!root.children) return root;
    return { ...root, children: root.children.filter(c => c.id !== id).map(c => deleteNodeFromTree(c, id)) };
  };

  // ─── File Actions ─────────────────────────────────────────────────────────

  const createFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    const id = uid();
    const newNode = { id, name, type: 'folder', children: [], createdAt: Date.now() };
    const updated = updateNode(tree, currentFolder.id, f => ({ ...f, children: [...(f.children || []), newNode] }));
    setTree(updated); saveTree(updated);
    setNewFolderName(''); setShowNewFolder(false);
    createFolderOnCloud(id, currentFolder.id === 'root' ? null : currentFolder.id, name);
  };

  const addFilesFromPicker = async (assets, parentId) => {
    let updated = tree;
    for (const asset of assets) {
      const id = uid();
      const uriParts = asset.uri.split('.');
      const ext = uriParts[uriParts.length - 1] || 'bin';
      const mimeType = asset.mimeType
        || (asset.type === 'video' ? `video/${ext}` : `image/${ext}`)
        || 'application/octet-stream';
      const rawName  = asset.name || asset.fileName || asset.filename || `file_${Date.now()}.${ext}`;
      const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const destDir  = `${FileSystem.documentDirectory}case_files/`;
      await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
      const dest = `${destDir}${id}_${safeName}`;
      await FileSystem.copyAsync({ from: asset.uri, to: dest });
      const newNode = { id, name: rawName, type: mimeType, uri: dest, size: asset.size || asset.fileSize, createdAt: Date.now() };

      if (mimeType.startsWith('video/')) {
        try {
          const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(dest, { time: 1000 });
          newNode.thumbnailUri = thumbUri;
        } catch (e) {
          console.warn('Video thumbnail error:', e);
        }
      }

      updated = updateNode(updated, parentId, f => ({ ...f, children: [...(f.children || []), newNode] }));
      uploadFileToCloud(id, parentId === 'root' ? null : parentId, rawName, mimeType, dest).catch(() => {});
    }
    setTree(updated); saveTree(updated);
  };

  const pickDocument = async () => {
    setShowAddMenu(false); setUploading(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
      if (!result.canceled && result.assets?.length) await addFilesFromPicker(result.assets, currentFolder.id);
    } catch (e) { console.error('Doc pick error:', e); Alert.alert('Error', e?.message || 'Could not pick document.'); }
    setUploading(false);
  };

  const pickImage = async () => {
    setShowAddMenu(false); setUploading(true);
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Permission Required', 'Please allow access to your photo library in Settings.'); setUploading(false); return; }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        quality: 0.85,
        exif: false,
      });
      if (!result.canceled && result.assets?.length) await addFilesFromPicker(result.assets, currentFolder.id);
    } catch (e) { console.error('Image pick error:', e); Alert.alert('Error', e?.message || 'Could not pick media.'); }
    setUploading(false);
  };

  const takePhoto = async () => {
    setShowAddMenu(false); setUploading(true);
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Permission Required', 'Please allow camera access in Settings.'); setUploading(false); return; }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.85,
        exif: false,
      });
      if (!result.canceled && result.assets?.length) await addFilesFromPicker(result.assets, currentFolder.id);
    } catch (e) { console.error('Camera error:', e); Alert.alert('Error', e?.message || 'Could not capture media.'); }
    setUploading(false);
  };

  // ─── Single tap: open file ─────────────────────────────────────────────────

  const openFile = (item) => {
    if (item.type === 'folder') { openFolder(item); return; }
    if (!item.uri) { Alert.alert('File not available locally'); return; }
    if (item.type?.startsWith('image/')) {
      setImageViewer(item.uri);
    } else if (item.type?.startsWith('video/')) {
      setVideoViewer(item.uri);
    } else {
      Sharing.isAvailableAsync().then(can => {
        if (can) Sharing.shareAsync(item.uri, { mimeType: item.type, dialogTitle: 'Open with…' });
        else Alert.alert('Cannot open', 'No app available to open this file type.');
      });
    }
  };

  const handleDelete = (item) => {
    Alert.alert(`Delete "${item.name}"?`,
      item.type === 'folder' ? 'This will delete the folder and all its contents.' : 'This file will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => {
          const updated = deleteNodeFromTree(tree, item.id);
          setTree(updated); saveTree(updated); setSelected(null);
          deleteOnCloud(item.id);
        }},
      ]
    );
  };

  const handleRename = () => {
    const name = renameVal.trim();
    if (!name) return;
    const updated = updateNode(tree, renameTarget.id, n => ({ ...n, name }));
    setTree(updated); saveTree(updated);
    renameOnCloud(renameTarget.id, name);
    setShowRename(false); setRenameTarget(null); setSelected(null);
  };

  const handleShare = async (item) => {
    if (!item.uri) return;
    const can = await Sharing.isAvailableAsync();
    if (can) await Sharing.shareAsync(item.uri, { mimeType: item.type, dialogTitle: 'Share file' });
    else Alert.alert('Sharing not available on this device.');
  };

  const openFolder  = (f) => { setPathStack(p => [...p, f.id]); setSearch(''); setSelected(null); };
  const goBack      = () => { setPathStack(p => p.slice(0, -1)); setSearch(''); setSelected(null); };
  const navigateTo  = (i) => { setPathStack(p => p.slice(0, i + 1)); setSearch(''); setSelected(null); };

  // ─── Derived data ─────────────────────────────────────────────────────────

  const rawItems = currentFolder.children || [];
  const allItems = [...rawItems.filter(i => i.type === 'folder'), ...rawItems.filter(i => i.type !== 'folder')];
  const filtered = search.trim()
    ? allItems.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))
    : allItems;

  const crumbs = ['My Files', ...pathStack.map(id => {
    let node = tree;
    for (const pid of pathStack.slice(0, pathStack.indexOf(id) + 1)) node = node.children?.find(c => c.id === pid) || node;
    return node?.name || id;
  })];

  const countAll = (node) => { let c = 0; for (const ch of (node.children || [])) c += ch.type === 'folder' ? countAll(ch) : 1; return c; };

  // ─── Render item ──────────────────────────────────────────────────────────

  const renderItem = (item, index) => {
    const isFolder = item.type === 'folder';
    const icon     = isFolder ? null : fileIcon(item.type);
    const isImage  = item.type?.startsWith('image/');
    const isVideo  = item.type?.startsWith('video/');
    const isSel    = selected?.id === item.id;

    if (viewMode === 'list') {
      return (
        <Animatable.View animation="fadeInUp" delay={index * 25} duration={280} key={item.id}>
          <TouchableOpacity
            style={[styles.listItem, { backgroundColor: isSel ? (isDark ? '#1E3A5F' : '#EFF6FF') : surface, borderColor: isSel ? accent : border }]}
            onPress={() => openFile(item)}
            onLongPress={() => setSelected(item)}
            activeOpacity={0.75}
          >
            <View style={[styles.listIconWrap, { backgroundColor: isFolder ? '#EFF6FF' : (isDark ? '#1E293B' : '#F8FAFC') }]}>
              {isFolder  ? <Ionicons name="folder" size={26} color={accent} />
               : isImage ? <Image source={{ uri: item.uri }} style={styles.listThumb} />
               : isVideo ? <DynamicVideoThumbnail item={item} style={styles.listThumb} iconName="play-circle" iconSize={24} />
               :           <Ionicons name={icon.name} size={26} color={icon.color} />}
            </View>
            <View style={styles.listMeta}>
              <Text style={[styles.listName, { color: textColor }]} numberOfLines={1}>{item.name}</Text>
              <Text style={[styles.listSub, { color: muted }]}>
                {isFolder ? `${(item.children || []).length} items · ${formatDate(item.createdAt)}` : `${formatBytes(item.size)} · ${formatDate(item.createdAt)}`}
              </Text>
            </View>
            {isFolder
              ? <Ionicons name="chevron-forward" size={18} color={muted} />
              : <TouchableOpacity onPress={() => setSelected(item)} style={{ padding: 6 }}><Ionicons name="ellipsis-vertical" size={16} color={muted} /></TouchableOpacity>}
          </TouchableOpacity>
        </Animatable.View>
      );
    }

    return (
      <Animatable.View animation="zoomIn" delay={index * 35} duration={280} key={item.id} style={styles.gridItemWrap}>
        <TouchableOpacity
          style={[styles.gridItem, { backgroundColor: isSel ? (isDark ? '#1E3A5F' : '#EFF6FF') : surface, borderColor: isSel ? accent : border }]}
          onPress={() => openFile(item)}
          onLongPress={() => setSelected(item)}
          activeOpacity={0.75}
        >
          {isFolder  ? <LinearGradient colors={[BLUE, BLUE2]} style={styles.gridFolderIcon}><Ionicons name="folder-open" size={30} color="#FFF" /></LinearGradient>
           : isImage  ? <Image source={{ uri: item.uri }} style={styles.gridImageThumb} />
           : isVideo  ? (
              <View style={[styles.gridFolderIcon, { backgroundColor: '#1E1B4B', overflow: 'hidden' }]}>
                {item.thumbnailUri ? <Image source={{ uri: item.thumbnailUri }} style={[StyleSheet.absoluteFill, { opacity: 0.6 }]} resizeMode="cover" /> : null}
                <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="play-circle" size={34} color="#FFF" /></View>
              </View>
             )
           :            <View style={[styles.gridFileIcon, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' }]}><Ionicons name={icon.name} size={30} color={icon.color} /></View>}
          <Text style={[styles.gridLabel, { color: textColor }]} numberOfLines={2}>{item.name}</Text>
          {isFolder && <Text style={[styles.gridSub, { color: muted }]}>{(item.children || []).length} items</Text>}
        </TouchableOpacity>
      </Animatable.View>
    );
  };

  // ─── Loading ──────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={BLUE} />
      </View>
    );
  }

  // ─── Main UI ──────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: textColor }]}>Case Files</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.headerSub, { color: muted }]}>{countAll(tree)} files</Text>
            {syncing && (
              <><ActivityIndicator size="small" color={accent} /><Text style={{ color: accent, fontSize: 11 }}>Syncing…</Text></>
            )}
          </View>
        </View>
        <TouchableOpacity
          style={[styles.viewToggle, { backgroundColor: surface, borderColor: border }]}
          onPress={() => setViewMode(v => v === 'grid' ? 'list' : 'grid')}
        >
          <Ionicons name={viewMode === 'grid' ? 'list' : 'grid'} size={20} color={accent} />
        </TouchableOpacity>
      </View>

      {/* Breadcrumb */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.breadcrumbScroll} contentContainerStyle={styles.breadcrumbContent}>
        {crumbs.map((crumb, i) => (
          <View key={i} style={styles.breadcrumbItem}>
            {i > 0 && <Ionicons name="chevron-forward" size={14} color={muted} style={{ marginRight: 4 }} />}
            <TouchableOpacity onPress={() => i === 0 ? (setPathStack([]), setSearch('')) : navigateTo(i - 1)}>
              <Text style={[styles.breadcrumbText, { color: i === crumbs.length - 1 ? accent : muted, fontWeight: i === crumbs.length - 1 ? '700' : '500' }]}>
                {crumb}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>

      {/* Search */}
      <View style={[styles.searchBar, { backgroundColor: surface, borderColor: border }]}>
        <Ionicons name="search" size={18} color={muted} style={{ marginRight: 8 }} />
        <TextInput
          style={[styles.searchInput, { color: textColor }]}
          placeholder="Search files and folders…"
          placeholderTextColor={muted}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Back button */}
      {pathStack.length > 0 && (
        <TouchableOpacity style={[styles.backBtn, { backgroundColor: surface, borderColor: border }]} onPress={goBack}>
          <Ionicons name="arrow-back" size={16} color={accent} />
          <Text style={[styles.backBtnText, { color: accent }]}>Back</Text>
        </TouchableOpacity>
      )}

      {/* Upload banner */}
      {uploading && (
        <View style={[styles.uploadingBanner, { backgroundColor: isDark ? '#1E3A5F' : '#EFF6FF' }]}>
          <ActivityIndicator size="small" color={accent} />
          <Text style={[styles.uploadingText, { color: accent }]}>Saving files…</Text>
        </View>
      )}

      {/* Content */}
      {filtered.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Animatable.View animation="pulse" iterationCount="infinite" duration={2200}>
            <LinearGradient colors={[BLUE, BLUE2]} style={styles.emptyIcon}>
              <Ionicons name="folder-open-outline" size={48} color="#FFF" />
            </LinearGradient>
          </Animatable.View>
          <Text style={[styles.emptyTitle, { color: textColor }]}>{search ? 'No results found' : 'This folder is empty'}</Text>
          <Text style={[styles.emptySub, { color: muted }]}>{search ? 'Try a different search term.' : 'Create a folder or add files to get started.'}</Text>
        </View>
      ) : viewMode === 'grid' ? (
        <ScrollView contentContainerStyle={[styles.gridContainer, { paddingBottom: 140 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.gridRow}>{filtered.map((item, i) => renderItem(item, i))}</View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
          {filtered.map((item, i) => renderItem(item, i))}
        </ScrollView>
      )}

      {/* Add menu overlay */}
      {showAddMenu && <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setShowAddMenu(false)} />}
      {showAddMenu && (
        <Animatable.View animation="fadeInUp" duration={200} style={[styles.addMenu, { backgroundColor: surface, borderColor: border }]}>
          {[
            { icon: 'folder-plus',    label: 'New Folder',            color: BLUE,      onPress: () => { setShowAddMenu(false); setNewFolderName(''); setShowNewFolder(true); } },
            { icon: 'file-document',  label: 'Import Document / PDF', color: '#EF4444', onPress: pickDocument },
            { icon: 'image-multiple', label: 'Import Photos & Videos', color: BLUE2,    onPress: pickImage },
            { icon: 'camera',         label: 'Take Photo / Video',    color: '#10B981', onPress: takePhoto },
          ].map((opt, i, arr) => (
            <TouchableOpacity key={i} style={[styles.addMenuItem, i < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: border }]} onPress={opt.onPress} activeOpacity={0.7}>
              <View style={[styles.addMenuIcon, { backgroundColor: opt.color + '22' }]}>
                <MaterialCommunityIcons name={opt.icon} size={22} color={opt.color} />
              </View>
              <Text style={[styles.addMenuLabel, { color: textColor }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </Animatable.View>
      )}

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setShowAddMenu(v => !v)} activeOpacity={0.85}>
        <LinearGradient colors={[BLUE, BLUE2]} style={styles.fabGradient}>
          <Ionicons name={showAddMenu ? 'close' : 'add'} size={28} color="#FFF" />
        </LinearGradient>
      </TouchableOpacity>

      {/* New Folder Modal */}
      <Modal visible={showNewFolder} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Animatable.View animation="zoomIn" duration={250} style={[styles.modalBox, { backgroundColor: surface }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>New Folder</Text>
            <TextInput
              style={[styles.modalInput, { color: textColor, borderColor: border, backgroundColor: surface2 }]}
              placeholder="Folder name…" placeholderTextColor={muted}
              value={newFolderName} onChangeText={setNewFolderName}
              autoFocus onSubmitEditing={createFolder}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.modalBtn, { borderColor: border }]} onPress={() => setShowNewFolder(false)}>
                <Text style={[styles.modalBtnText, { color: muted }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtnPrimary, { opacity: newFolderName.trim() ? 1 : 0.5, backgroundColor: BLUE }]} onPress={createFolder}>
                <Text style={styles.modalBtnPrimaryText}>Create</Text>
              </TouchableOpacity>
            </View>
          </Animatable.View>
        </View>
      </Modal>

      {/* Rename Modal */}
      <Modal visible={showRename} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Animatable.View animation="zoomIn" duration={250} style={[styles.modalBox, { backgroundColor: surface }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>Rename</Text>
            <TextInput
              style={[styles.modalInput, { color: textColor, borderColor: border, backgroundColor: surface2 }]}
              value={renameVal} onChangeText={setRenameVal}
              autoFocus onSubmitEditing={handleRename}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.modalBtn, { borderColor: border }]} onPress={() => { setShowRename(false); setSelected(null); }}>
                <Text style={[styles.modalBtnText, { color: muted }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtnPrimary, { opacity: renameVal.trim() ? 1 : 0.5, backgroundColor: BLUE }]} onPress={handleRename}>
                <Text style={styles.modalBtnPrimaryText}>Rename</Text>
              </TouchableOpacity>
            </View>
          </Animatable.View>
        </View>
      </Modal>

      {/* Long-press Action Sheet */}
      <Modal visible={!!selected} transparent animationType="slide">
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setSelected(null)} />
        {selected && (
          <Animatable.View animation="slideInUp" duration={300} style={[styles.actionSheet, { backgroundColor: surface }]}>
            <View style={[styles.sheetHandle, { backgroundColor: border }]} />

            {/* Item preview header */}
            <View style={styles.sheetHeader}>
              <View style={[styles.sheetIconWrap, { backgroundColor: selected.type === 'folder' ? '#EFF6FF' : (isDark ? '#1E293B' : '#F1F5F9') }]}>
                {selected.type === 'folder'              ? <Ionicons name="folder" size={30} color={accent} />
                 : selected.type?.startsWith('image/')   ? <Image source={{ uri: selected.uri }} style={{ width: 52, height: 52, borderRadius: 12 }} />
                 : selected.type?.startsWith('video/')   ? <DynamicVideoThumbnail item={selected} style={{ width: 52, height: 52, borderRadius: 12 }} iconName="videocam" iconSize={26} />
                 :                                         <Ionicons name={fileIcon(selected.type).name} size={30} color={fileIcon(selected.type).color} />}
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={[styles.sheetName, { color: textColor }]} numberOfLines={2}>{selected.name}</Text>
                <Text style={[styles.sheetMeta, { color: muted }]}>
                  {selected.type === 'folder' ? `${(selected.children || []).length} items` : formatBytes(selected.size)} · {formatDate(selected.createdAt)}
                </Text>
              </View>
            </View>

            {/* Actions */}
            {[
              selected.type === 'folder' && {
                icon: 'folder-open-outline', label: 'Open Folder', color: accent,
                onPress: () => { openFolder(selected); setSelected(null); },
              },
              selected.type !== 'folder' && {
                icon: selected.type?.startsWith('image/') ? 'eye-outline' : selected.type?.startsWith('video/') ? 'play-circle-outline' : 'open-outline',
                label: selected.type?.startsWith('image/') ? 'View Image' : selected.type?.startsWith('video/') ? 'Play Video' : 'Open With…',
                color: '#10B981',
                onPress: () => { openFile(selected); setSelected(null); },
              },
              { icon: 'pencil-outline', label: 'Rename', color: '#F59E0B', onPress: () => { setRenameTarget(selected); setRenameVal(selected.name); setShowRename(true); setSelected(null); } },
              selected.type !== 'folder' && {
                icon: 'share-social-outline', label: 'Share', color: BLUE,
                onPress: () => { handleShare(selected); setSelected(null); },
              },
              { icon: 'trash-outline', label: 'Delete', color: '#EF4444', onPress: () => handleDelete(selected) },
            ].filter(Boolean).map((action, i, arr) => (
              <TouchableOpacity
                key={i}
                style={[styles.actionItem, i < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border }]}
                onPress={action.onPress}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconCircle, { backgroundColor: action.color + '18' }]}>
                  <Ionicons name={action.icon} size={20} color={action.color} />
                </View>
                <Text style={[styles.actionLabel, { color: action.label === 'Delete' ? '#EF4444' : textColor }]}>{action.label}</Text>
                <Ionicons name="chevron-forward" size={16} color={muted} />
              </TouchableOpacity>
            ))}

            <TouchableOpacity style={[styles.cancelBtn, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]} onPress={() => setSelected(null)}>
              <Text style={[styles.cancelBtnText, { color: muted }]}>Cancel</Text>
            </TouchableOpacity>
          </Animatable.View>
        )}
      </Modal>

      {/* Full-screen Image Viewer */}
      <Modal visible={!!imageViewer} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setImageViewer(null)}>
        <View style={styles.viewerBg}>
          <TouchableOpacity style={[styles.viewerClose, { zIndex: 999 }]} onPress={() => setImageViewer(null)}>
            <Ionicons name="close" size={28} color="#FFF" />
          </TouchableOpacity>
          {imageViewer && (
            <ImageViewer
              imageUrls={[{ url: imageViewer }]}
              enableSwipeDown
              onSwipeDown={() => setImageViewer(null)}
              renderIndicator={() => null}
              backgroundColor="#000"
              style={{ width, height }}
            />
          )}
        </View>
      </Modal>

      {/* Video Player */}
      {videoViewer && <VideoPlayerModal uri={videoViewer} onClose={() => setVideoViewer(null)} />}
    </SafeAreaView>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  headerSub: { fontSize: 13, marginTop: 2 },
  viewToggle: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  breadcrumbScroll: { maxHeight: 36 },
  breadcrumbContent: { paddingHorizontal: 20, alignItems: 'center' },
  breadcrumbItem: { flexDirection: 'row', alignItems: 'center', marginRight: 4 },
  breadcrumbText: { fontSize: 13 },

  searchBar: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginTop: 10, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1 },
  searchInput: { flex: 1, fontSize: 15 },

  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 20, marginBottom: 8, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1 },
  backBtnText: { fontSize: 14, fontWeight: '600' },

  uploadingBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginBottom: 8, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12 },
  uploadingText: { fontSize: 14, fontWeight: '600' },

  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
  emptyIcon: { width: 96, height: 96, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  emptyTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptySub: { fontSize: 14, textAlign: 'center', paddingHorizontal: 40 },

  gridContainer: { paddingHorizontal: 20 },
  gridRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridItemWrap: { width: ITEM_SIZE },
  gridItem: { borderRadius: 18, borderWidth: 1, padding: 10, alignItems: 'center', overflow: 'hidden' },
  gridFolderIcon: { width: ITEM_SIZE - 20, height: ITEM_SIZE - 20, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  gridFileIcon: { width: ITEM_SIZE - 20, height: ITEM_SIZE - 20, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  gridImageThumb: { width: ITEM_SIZE - 20, height: ITEM_SIZE - 20, borderRadius: 14, marginBottom: 8 },
  gridLabel: { fontSize: 12, fontWeight: '600', textAlign: 'center', lineHeight: 16 },
  gridSub: { fontSize: 11, marginTop: 2 },

  listItem: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 8 },
  listIconWrap: { width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  listThumb: { width: 50, height: 50, borderRadius: 10 },
  listMeta: { flex: 1 },
  listName: { fontSize: 15, fontWeight: '600', marginBottom: 3 },
  listSub: { fontSize: 12 },

  fab: { position: 'absolute', bottom: 100, right: 24, borderRadius: 28, elevation: 8, shadowColor: BLUE, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 12 },
  fabGradient: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },

  menuOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 10 },
  addMenu: { position: 'absolute', bottom: 168, right: 24, width: 270, borderRadius: 20, borderWidth: 1, overflow: 'hidden', elevation: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 16, zIndex: 20 },
  addMenuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  addMenuIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  addMenuLabel: { fontSize: 14, fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  modalBox: { width: width - 64, borderRadius: 24, padding: 24 },
  modalTitle: { fontSize: 20, fontWeight: '800', marginBottom: 16 },
  modalInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, marginBottom: 20 },
  modalActions: { flexDirection: 'row', gap: 12 },
  modalBtn: { flex: 1, paddingVertical: 13, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  modalBtnText: { fontSize: 15, fontWeight: '600' },
  modalBtnPrimary: { flex: 1, paddingVertical: 13, borderRadius: 14, alignItems: 'center' },
  modalBtnPrimaryText: { fontSize: 15, fontWeight: '700', color: '#FFF' },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  actionSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 36, paddingTop: 12, elevation: 24 },
  sheetHandle: { width: 44, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 16, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E2E8F0' },
  sheetIconWrap: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sheetName: { fontSize: 16, fontWeight: '700' },
  sheetMeta: { fontSize: 12, marginTop: 3 },
  actionItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, paddingHorizontal: 20 },
  actionIconCircle: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  actionLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  cancelBtn: { marginHorizontal: 20, marginTop: 10, paddingVertical: 14, borderRadius: 16, alignItems: 'center' },
  cancelBtnText: { fontSize: 15, fontWeight: '600' },

  viewerBg: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  viewerClose: { position: 'absolute', top: 56, right: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  imageViewer: { width, height: height * 0.85 },
  videoViewer: { width, height: height * 0.6 },
});
