import React, { useState, useContext, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  Modal, TextInput, ScrollView, Alert, ActivityIndicator,
  Platform, StatusBar, Animated, Pressable, KeyboardAvoidingView
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

/* ── Helpers ─────────────────────────────────────────────────────────────── */
const TABS = [
  { key: 'upcoming', label: 'Upcoming', icon: 'time-outline' },
  { key: 'today',    label: 'Today',    icon: 'today-outline' },
  { key: 'past',     label: 'Past',     icon: 'checkmark-done-outline' },
];

const MONTHS     = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS       = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

const fmtDay  = (d) => DAYS[new Date(d).getDay()].slice(0, 3);
const fmtDate = (d) => {
  const dt = new Date(d);
  return `${MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
};

/** Convert a Date → "10:30 AM" */
const fmtTime = (d) => {
  let h = d.getHours(), m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
};

/** Convert a Date → "YYYY-MM-DD" for the API */
const toISODate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const EMPTY_STATE = () => ({
  title: '', clientName: '', oppositionName: '',
  oppositionLawyerName: '', judgeName: '', notes: '',
  pickedDate: new Date(),
  pickedTime: new Date(),
});

/* ── Form Text Field ─────────────────────────────────────────────────────── */
function FormField({ label, icon, value, onChangeText, placeholder, required, multiline, isDark, tc, mt, bd }) {
  const bg = isDark ? '#0F172A' : '#F8FAFC';
  return (
    <View style={ff.wrap}>
      <View style={ff.labelRow}>
        <Ionicons name={icon} size={13} color={mt} style={{ marginRight: 5 }} />
        <Text style={[ff.label, { color: mt }]}>
          {label}{required && <Text style={{ color: '#EF4444' }}> *</Text>}
        </Text>
      </View>
      <TextInput
        style={[ff.input, { backgroundColor: bg, color: tc, borderColor: bd, minHeight: multiline ? 80 : undefined, textAlignVertical: multiline ? 'top' : 'center' }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor={mt + '80'}
        multiline={multiline}
      />
    </View>
  );
}
const ff = StyleSheet.create({
  wrap:     { marginBottom: 14 },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  label:    { fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  input:    { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 12 : 10, fontSize: 14 },
});

/* ── Picker Row (tappable date/time button) ──────────────────────────────── */
function PickerRow({ label, icon, displayValue, onPress, required, isDark, tc, mt, bd, accentColor }) {
  const bg = isDark ? '#0F172A' : '#F8FAFC';
  return (
    <View style={ff.wrap}>
      <View style={ff.labelRow}>
        <Ionicons name={icon} size={13} color={mt} style={{ marginRight: 5 }} />
        <Text style={[ff.label, { color: mt }]}>
          {label}{required && <Text style={{ color: '#EF4444' }}> *</Text>}
        </Text>
      </View>
      <TouchableOpacity
        onPress={onPress}
        style={[ff.input, { backgroundColor: bg, borderColor: accentColor + '60', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
        activeOpacity={0.75}
      >
        <Text style={{ color: tc, fontSize: 14, fontWeight: '600' }}>{displayValue}</Text>
        <Ionicons name={icon} size={16} color={accentColor} />
      </TouchableOpacity>
    </View>
  );
}

/* ── Hearing Card ────────────────────────────────────────────────────────── */
function HearingCard({ item, onPress, onEdit, onDelete, isDark, tc, mt, bd, sf }) {
  const scaleA = useRef(new Animated.Value(1)).current;
  const dateObj = new Date(item.date);

  const onPressIn  = () => Animated.spring(scaleA, { toValue: 0.97, useNativeDriver: true }).start();
  const onPressOut = () => Animated.spring(scaleA, { toValue: 1,    useNativeDriver: true }).start();

  return (
    <Animated.View style={{ transform: [{ scale: scaleA }], marginBottom: 14 }}>
      <TouchableOpacity
        activeOpacity={0.95}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[hc.card, { backgroundColor: sf, borderColor: bd }]}
      >
        {/* Left date badge */}
        <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={hc.dateBadge}>
          <Text style={hc.dateDay}>{fmtDay(item.date)}</Text>
          <Text style={hc.dateNum}>{dateObj.getDate()}</Text>
          <Text style={hc.dateMon}>{MONTHS[dateObj.getMonth()]}</Text>
        </LinearGradient>

        {/* Content */}
        <View style={{ flex: 1, paddingLeft: 14 }}>
          <Text style={[hc.title, { color: tc }]} numberOfLines={1}>{item.title}</Text>
          <View style={hc.timeRow}>
            <Ionicons name="time-outline" size={12} color="#3B82F6" style={{ marginRight: 4 }} />
            <Text style={[hc.timeText, { color: '#3B82F6' }]}>{item.time}</Text>
          </View>
          <View style={hc.detailGrid}>
            {[
              { icon: 'person-outline',    val: item.clientName },
              { icon: 'library-outline',   val: item.judgeName },
              { icon: 'people-outline',    val: item.oppositionName },
              { icon: 'briefcase-outline', val: item.oppositionLawyerName },
            ].filter(d => d.val).map((d, i) => (
              <View key={i} style={hc.detailItem}>
                <Ionicons name={d.icon} size={12} color={mt} />
                <Text style={[hc.detailTxt, { color: mt }]} numberOfLines={1}> {d.val}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Action buttons */}
        <View style={hc.actions}>
          <TouchableOpacity onPress={() => onEdit(item)} style={[hc.actionBtn, { backgroundColor: '#3B82F610' }]}>
            <Ionicons name="create-outline" size={17} color="#3B82F6" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onDelete(item)} style={[hc.actionBtn, { backgroundColor: '#EF444410', marginTop: 8 }]}>
            <Ionicons name="trash-outline" size={17} color="#EF4444" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}
const hc = StyleSheet.create({
  card:       { flexDirection: 'row', borderRadius: 20, borderWidth: 1, padding: 14, alignItems: 'flex-start', elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8 },
  dateBadge:  { width: 58, minHeight: 72, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, flexShrink: 0 },
  dateDay:    { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '600', letterSpacing: 0.5 },
  dateNum:    { color: '#FFF', fontSize: 24, fontWeight: '800', lineHeight: 28 },
  dateMon:    { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '600' },
  title:      { fontSize: 15, fontWeight: '700', marginBottom: 3 },
  timeRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  timeText:   { fontSize: 12, fontWeight: '700' },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  detailItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#3B82F608', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 },
  detailTxt:  { fontSize: 11, fontWeight: '500' },
  actions:    { justifyContent: 'center', alignItems: 'center', paddingLeft: 10 },
  actionBtn:  { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});

/* ── Empty State ─────────────────────────────────────────────────────────── */
function EmptyState({ tab, mt }) {
  const msgs = {
    upcoming: { icon: 'calendar-outline',             title: 'No Upcoming Hearings', sub: 'Tap + to schedule your next hearing.' },
    today:    { icon: 'today-outline',                title: 'Nothing Today',         sub: 'You have no hearings scheduled for today.' },
    past:     { icon: 'checkmark-done-circle-outline',title: 'No Past Hearings',      sub: 'Completed hearings will appear here.' },
  };
  const { icon, title, sub } = msgs[tab] || msgs.upcoming;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 }}>
      <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: '#3B82F612', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
        <Ionicons name={icon} size={38} color="#3B82F6" />
      </View>
      <Text style={{ fontSize: 17, fontWeight: '700', color: mt, marginBottom: 6 }}>{title}</Text>
      <Text style={{ fontSize: 13, color: mt + '99', textAlign: 'center', maxWidth: 240 }}>{sub}</Text>
    </View>
  );
}

/* ══════════════════════════ Main Screen ════════════════════════════════════ */
export default function HearingsScreen() {
  const { isDark } = useContext(ThemeContext);
  const { token }  = useContext(AuthContext);
  const insets     = useSafeAreaInsets();

  const tc  = isDark ? '#F8FAFC' : '#0F172A';
  const mt  = isDark ? '#94A3B8' : '#64748B';
  const sf  = isDark ? '#1E293B' : '#FFFFFF';
  const bd  = isDark ? '#334155' : '#E2E8F0';
  const bg  = isDark ? '#0F172A' : '#F1F5F9';

  /* ── State ──────────────────────────────────────────────────────────────── */
  const [activeTab,  setActiveTab]  = useState('upcoming');
  const [hearings,   setHearings]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [formOpen,   setFormOpen]   = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form,       setForm]       = useState(EMPTY_STATE());
  const [saving,     setSaving]     = useState(false);

  // Search & Filter State
  const [searchQueries, setSearchQueries] = useState({ upcoming: '', today: '', past: '' });
  const [dateFilters,   setDateFilters]   = useState({ upcoming: null, past: null });
  const [detailsOpen,   setDetailsOpen]   = useState(false);
  const [selectedItem,  setSelectedItem]  = useState(null);

  // Picker visibility (Android requires explicit show)
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  // iOS picker modal (so it doesn't block scroll)
  const [iosPickerMode,    setIosPickerMode]    = useState(null); // 'date' | 'time' | 'filter' | null
  const [iosTempDate,      setIosTempDate]      = useState(new Date());

  const slideA = useRef(new Animated.Value(600)).current;

  /* ── Fetch ──────────────────────────────────────────────────────────────── */
  const load = useCallback(async (tab = activeTab) => {
    setLoading(true);
    try {
      const r = await fetch(`${API_ORIGIN}/hearings?tab=${tab}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const j = await r.json();
      if (j.success) setHearings(j.data.hearings);
    } catch (_) {} finally { setLoading(false); }
  }, [token, activeTab]);

  useFocusEffect(useCallback(() => { load(activeTab); }, [activeTab]));

  /* ── Open Form ──────────────────────────────────────────────────────────── */
  const openForm = (hearing = null) => {
    if (hearing) {
      const d = new Date(hearing.date);
      // Parse stored time string back to a Date for the time picker
      const timeParts = hearing.time?.match(/(\d+):(\d+)\s*(AM|PM)/i);
      let timeDate = new Date();
      if (timeParts) {
        let h = parseInt(timeParts[1], 10);
        const m = parseInt(timeParts[2], 10);
        const ampm = timeParts[3].toUpperCase();
        if (ampm === 'PM' && h !== 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        timeDate.setHours(h, m, 0, 0);
      }
      setForm({
        title:                hearing.title                || '',
        clientName:           hearing.clientName           || '',
        oppositionName:       hearing.oppositionName       || '',
        oppositionLawyerName: hearing.oppositionLawyerName || '',
        judgeName:            hearing.judgeName            || '',
        notes:                hearing.notes                || '',
        pickedDate:           d,
        pickedTime:           timeDate,
      });
      setEditTarget(hearing);
    } else {
      setForm(EMPTY_STATE());
      setEditTarget(null);
    }
    setFormOpen(true);
    Animated.spring(slideA, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
  };

  const closeForm = () => {
    setShowDatePicker(false);
    setShowTimePicker(false);
    setIosPickerMode(null);
    Animated.timing(slideA, { toValue: 600, duration: 260, useNativeDriver: true }).start(() => setFormOpen(false));
  };

  /* ── Date/Time picker handlers ──────────────────────────────────────────── */
  const onAndroidDateChange = (event, selectedDate) => {
    setShowDatePicker(false);
    if (event.type === 'set' && selectedDate) {
      setForm(f => ({ ...f, pickedDate: selectedDate }));
    }
  };

  const onAndroidTimeChange = (event, selectedTime) => {
    setShowTimePicker(false);
    if (event.type === 'set' && selectedTime) {
      setForm(f => ({ ...f, pickedTime: selectedTime }));
    }
  };

  const openIosPicker = (mode) => {
    if (mode === 'filter') {
      setIosTempDate(dateFilters[activeTab] || new Date());
    } else {
      setIosTempDate(mode === 'date' ? form.pickedDate : form.pickedTime);
    }
    setIosPickerMode(mode);
  };

  const confirmIosPicker = () => {
    if (iosPickerMode === 'date') setForm(f => ({ ...f, pickedDate: iosTempDate }));
    else if (iosPickerMode === 'time') setForm(f => ({ ...f, pickedTime: iosTempDate }));
    else if (iosPickerMode === 'filter') setDateFilters(f => ({ ...f, [activeTab]: iosTempDate }));
    setIosPickerMode(null);
  };

  /* ── Save ───────────────────────────────────────────────────────────────── */
  const handleSave = async () => {
    const { title, clientName, pickedDate, pickedTime } = form;
    if (!title.trim() || !clientName.trim()) {
      Alert.alert('Missing Fields', 'Title and Client Name are required.');
      return;
    }
    setSaving(true);
    try {
      const url    = editTarget ? `${API_ORIGIN}/hearings/${editTarget._id}` : `${API_ORIGIN}/hearings`;
      const method = editTarget ? 'PATCH' : 'POST';
      const body = {
        title:                form.title.trim(),
        date:                 toISODate(pickedDate),
        time:                 fmtTime(pickedTime),
        clientName:           form.clientName.trim(),
        oppositionName:       form.oppositionName.trim(),
        oppositionLawyerName: form.oppositionLawyerName.trim(),
        judgeName:            form.judgeName.trim(),
        notes:                form.notes.trim(),
      };
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body)
      });
      const j = await r.json();
      if (j.success) { closeForm(); load(activeTab); }
      else Alert.alert('Error', j.message || 'Failed to save hearing');
    } catch (_) {
      Alert.alert('Error', 'Something went wrong');
    } finally { setSaving(false); }
  };

  /* ── Delete ─────────────────────────────────────────────────────────────── */
  const handleDelete = (item) => {
    Alert.alert('Delete Hearing', `Delete "${item.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await fetch(`${API_ORIGIN}/hearings/${item._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
            load(activeTab);
          } catch (_) {}
        }
      }
    ]);
  };

  const switchTab = (key) => { setActiveTab(key); load(key); };

  /* ── Filtering Logic ────────────────────────────────────────────────────── */
  const filteredHearings = hearings.filter(h => {
    // Search Filter
    const q = searchQueries[activeTab].toLowerCase().trim();
    if (q) {
      const match = (
        h.title?.toLowerCase().includes(q) ||
        h.clientName?.toLowerCase().includes(q) ||
        h.judgeName?.toLowerCase().includes(q) ||
        h.oppositionName?.toLowerCase().includes(q) ||
        h.oppositionLawyerName?.toLowerCase().includes(q)
      );
      if (!match) return false;
    }

    // Date Filter (Upcoming / Past)
    const df = dateFilters[activeTab];
    if (df && (activeTab === 'upcoming' || activeTab === 'past')) {
      const hDate = new Date(h.date);
      hDate.setHours(0,0,0,0);
      const fDate = new Date(df);
      fDate.setHours(0,0,0,0);

      if (activeTab === 'upcoming' && hDate < fDate) return false;
      if (activeTab === 'past' && hDate > fDate) return false;
    }

    return true;
  });

  const openDetails = (item) => {
    setSelectedItem(item);
    setDetailsOpen(true);
  };

  /* ── Date display strings ───────────────────────────────────────────────── */
  const displayDate = `${DAYS[form.pickedDate.getDay()]}, ${MONTHS_LONG[form.pickedDate.getMonth()]} ${form.pickedDate.getDate()}, ${form.pickedDate.getFullYear()}`;
  const displayTime = fmtTime(form.pickedTime);

  /* ── Render ─────────────────────────────────────────────────────────────── */
  return (
    <View style={[s.root, { backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <LinearGradient
        colors={isDark ? ['#0F172A', '#1E293B'] : ['#EFF6FF', '#F1F5F9']}
        style={[s.header, { paddingTop: insets.top + 10 }]}
      >
        <View style={s.headerInner}>
          <View>
            <Text style={[s.headerTitle, { color: tc }]}>Hearings</Text>
            <Text style={[s.headerSub, { color: mt }]}>Manage your court schedule</Text>
          </View>
          <TouchableOpacity onPress={() => openForm()} style={s.addBtn}>
            <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={s.addGrad}>
              <Ionicons name="add" size={24} color="#FFF" />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Tabs */}
        <View style={[s.tabRow, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0' }]}>
          {TABS.map(t => {
            const active = activeTab === t.key;
            return (
              <TouchableOpacity key={t.key} onPress={() => switchTab(t.key)} style={s.tabBtn} activeOpacity={0.8}>
                {active ? (
                  <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={s.tabActive}>
                    <Ionicons name={t.icon} size={13} color="#FFF" style={{ marginRight: 4 }} />
                    <Text style={s.tabActiveTxt}>{t.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={s.tabInactive}>
                    <Ionicons name={t.icon} size={13} color={mt} style={{ marginRight: 4 }} />
                    <Text style={[s.tabInactiveTxt, { color: mt }]}>{t.label}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Search & Filter Bar */}
        <View style={s.filterContainer}>
          <View style={[s.searchBar, { backgroundColor: isDark ? '#1E293B' : '#FFF', borderColor: bd }]}>
            <Ionicons name="search-outline" size={18} color={mt} style={{ marginRight: 10 }} />
            <TextInput
              style={[s.searchInput, { color: tc }]}
              placeholder={`Search in ${activeTab}...`}
              placeholderTextColor={mt + '80'}
              value={searchQueries[activeTab]}
              onChangeText={v => setSearchQueries(prev => ({ ...prev, [activeTab]: v }))}
            />
            {searchQueries[activeTab] !== '' && (
              <TouchableOpacity onPress={() => setSearchQueries(prev => ({ ...prev, [activeTab]: '' }))}>
                <Ionicons name="close-circle" size={18} color={mt} />
              </TouchableOpacity>
            )}
          </View>

          {(activeTab === 'upcoming' || activeTab === 'past') && (
            <TouchableOpacity
              onPress={() => Platform.OS === 'ios' ? openIosPicker('filter') : setShowDatePicker(true)}
              style={[s.filterBtn, { backgroundColor: dateFilters[activeTab] ? '#3B82F615' : (isDark ? '#1E293B' : '#FFF'), borderColor: dateFilters[activeTab] ? '#3B82F6' : bd }]}
            >
              <Ionicons name="calendar-outline" size={18} color={dateFilters[activeTab] ? '#3B82F6' : mt} />
              {dateFilters[activeTab] && (
                <TouchableOpacity onPress={() => setDateFilters(prev => ({ ...prev, [activeTab]: null }))} style={s.clearDateBtn}>
                  <Ionicons name="close-circle" size={12} color="#3B82F6" />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      {/* Android Filter Date Picker */}
      {Platform.OS === 'android' && showDatePicker && !formOpen && (
        <DateTimePicker
          value={dateFilters[activeTab] || new Date()}
          mode="date"
          display="default"
          onChange={(e, d) => {
            setShowDatePicker(false);
            if (e.type === 'set' && d) setDateFilters(prev => ({ ...prev, [activeTab]: d }));
          }}
        />
      )}

      {/* ── List ─────────────────────────────────────────────────────────── */}
      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color="#3B82F6" /></View>
      ) : (
        <FlatList
          data={filteredHearings}
          keyExtractor={h => h._id}
          contentContainerStyle={[s.list, filteredHearings.length === 0 && { flex: 1 }]}
          ListEmptyComponent={<EmptyState tab={activeTab} mt={mt} />}
          renderItem={({ item }) => (
            <HearingCard item={item} onPress={() => openDetails(item)} onEdit={openForm} onDelete={handleDelete} isDark={isDark} tc={tc} mt={mt} bd={bd} sf={sf} />
          )}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* ── Add / Edit Bottom Sheet ───────────────────────────────────────── */}
      <Modal visible={formOpen} transparent animationType="none" onRequestClose={closeForm}>
        <KeyboardAvoidingView 
          style={{ flex: 1 }} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <Pressable style={s.sheetOverlay} onPress={closeForm} />
          <Animated.View style={[s.sheet, { backgroundColor: sf, transform: [{ translateY: slideA }], paddingBottom: insets.bottom + 16 }]}>
            {/* Handle */}
            <View style={[s.sheetHandle, { backgroundColor: bd }]} />

            {/* Sheet header */}
            <View style={s.sheetHeaderRow}>
              <View style={[s.sheetIconWrap, { backgroundColor: '#3B82F615' }]}>
                <Ionicons name={editTarget ? 'create-outline' : 'add-circle-outline'} size={22} color="#3B82F6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.sheetTitle, { color: tc }]}>{editTarget ? 'Edit Hearing' : 'New Hearing'}</Text>
                <Text style={[s.sheetSub, { color: mt }]}>{editTarget ? 'Update the hearing details' : 'Schedule a new court hearing'}</Text>
              </View>
              <TouchableOpacity onPress={closeForm} style={[s.sheetClose, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]}>
                <Ionicons name="close" size={18} color={mt} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

              {/* Case Title */}
              <FormField label="Case Title" icon="document-text-outline" required
                value={form.title} onChangeText={v => setForm(f => ({ ...f, title: v }))}
                placeholder="e.g. Smith vs Johnson" isDark={isDark} tc={tc} mt={mt} bd={bd} />

              {/* ── Date Picker ── */}
              <PickerRow
                label="Hearing Date" icon="calendar-outline" required
                displayValue={displayDate}
                onPress={() => Platform.OS === 'ios' ? openIosPicker('date') : setShowDatePicker(true)}
                isDark={isDark} tc={tc} mt={mt} bd={bd} accentColor="#3B82F6"
              />
              {/* Android inline date picker */}
              {Platform.OS === 'android' && showDatePicker && (
                <DateTimePicker
                  value={form.pickedDate}
                  mode="date"
                  display="default"
                  onChange={onAndroidDateChange}
                  minimumDate={new Date(2000, 0, 1)}
                />
              )}

              {/* ── Time Picker ── */}
              <PickerRow
                label="Hearing Time" icon="time-outline" required
                displayValue={displayTime}
                onPress={() => Platform.OS === 'ios' ? openIosPicker('time') : setShowTimePicker(true)}
                isDark={isDark} tc={tc} mt={mt} bd={bd} accentColor="#8B5CF6"
              />
              {/* Android inline time picker */}
              {Platform.OS === 'android' && showTimePicker && (
                <DateTimePicker
                  value={form.pickedTime}
                  mode="time"
                  display="default"
                  is24Hour={false}
                  onChange={onAndroidTimeChange}
                />
              )}

              <FormField label="Client Name" icon="person-outline" required
                value={form.clientName} onChangeText={v => setForm(f => ({ ...f, clientName: v }))}
                placeholder="Your client's full name" isDark={isDark} tc={tc} mt={mt} bd={bd} />

              <FormField label="Opposition Name" icon="people-outline"
                value={form.oppositionName} onChangeText={v => setForm(f => ({ ...f, oppositionName: v }))}
                placeholder="Opposing party's name" isDark={isDark} tc={tc} mt={mt} bd={bd} />

              <FormField label="Opposition Lawyer" icon="briefcase-outline"
                value={form.oppositionLawyerName} onChangeText={v => setForm(f => ({ ...f, oppositionLawyerName: v }))}
                placeholder="Opposing lawyer's name" isDark={isDark} tc={tc} mt={mt} bd={bd} />

              <FormField label="Judge Name" icon="library-outline"
                value={form.judgeName} onChangeText={v => setForm(f => ({ ...f, judgeName: v }))}
                placeholder="Presiding judge's name" isDark={isDark} tc={tc} mt={mt} bd={bd} />

              <FormField label="Notes" icon="chatbox-ellipses-outline" multiline
                value={form.notes} onChangeText={v => setForm(f => ({ ...f, notes: v }))}
                placeholder="Any additional notes…" isDark={isDark} tc={tc} mt={mt} bd={bd} />

            </ScrollView>

            <TouchableOpacity onPress={handleSave} disabled={saving} style={{ marginTop: 8 }}>
              <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={s.saveBtn}>
                {saving
                  ? <ActivityIndicator size="small" color="#FFF" />
                  : <>
                      <Ionicons name={editTarget ? 'checkmark-circle-outline' : 'add-circle-outline'} size={20} color="#FFF" style={{ marginRight: 8 }} />
                      <Text style={s.saveTxt}>{editTarget ? 'Update Hearing' : 'Add Hearing'}</Text>
                    </>}
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Details Modal ───────────────────────────────────────────────── */}
      <Modal visible={detailsOpen} transparent animationType="fade" onRequestClose={() => setDetailsOpen(false)}>
        <View style={s.sheetOverlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setDetailsOpen(false)} />
          <View style={[s.detailsSheet, { backgroundColor: sf }]}>
            <View style={[s.sheetHandle, { backgroundColor: bd }]} />
            
            {selectedItem && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={s.detailsHeader}>
                  <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={s.detailsDateBadge}>
                    <Text style={s.detailsDateDay}>{fmtDay(selectedItem.date)}</Text>
                    <Text style={s.detailsDateNum}>{new Date(selectedItem.date).getDate()}</Text>
                    <Text style={s.detailsDateMon}>{MONTHS[new Date(selectedItem.date).getMonth()]}</Text>
                  </LinearGradient>
                  <View style={{ flex: 1, marginLeft: 16 }}>
                    <Text style={[s.detailsTitle, { color: tc }]}>{selectedItem.title}</Text>
                    <View style={s.detailsTimeRow}>
                      <Ionicons name="time-outline" size={16} color="#3B82F6" style={{ marginRight: 6 }} />
                      <Text style={s.detailsTimeText}>{selectedItem.time}</Text>
                    </View>
                  </View>
                </View>

                <View style={[s.divider, { backgroundColor: bd }]} />

                <View style={s.detailsGrid}>
                  <DetailItem icon="person-outline" label="Client Name" value={selectedItem.clientName} tc={tc} mt={mt} />
                  <DetailItem icon="people-outline" label="Opposition" value={selectedItem.oppositionName || 'N/A'} tc={tc} mt={mt} />
                  <DetailItem icon="briefcase-outline" label="Opp. Lawyer" value={selectedItem.oppositionLawyerName || 'N/A'} tc={tc} mt={mt} />
                  <DetailItem icon="library-outline" label="Judge Name" value={selectedItem.judgeName || 'N/A'} tc={tc} mt={mt} />
                </View>

                {selectedItem.notes && (
                  <View style={s.notesSection}>
                    <Text style={[s.notesLabel, { color: mt }]}>Notes</Text>
                    <View style={[s.notesBox, { backgroundColor: isDark ? '#0F172A' : '#F8FAFC', borderColor: bd }]}>
                      <Text style={[s.notesText, { color: tc }]}>{selectedItem.notes}</Text>
                    </View>
                  </View>
                )}

                <View style={s.detailsActions}>
                  <TouchableOpacity 
                    onPress={() => { setDetailsOpen(false); openForm(selectedItem); }}
                    style={[s.detailsActionBtn, { backgroundColor: '#3B82F615' }]}
                  >
                    <Ionicons name="create-outline" size={20} color="#3B82F6" />
                    <Text style={[s.detailsActionTxt, { color: '#3B82F6' }]}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    onPress={() => { setDetailsOpen(false); handleDelete(selectedItem); }}
                    style={[s.detailsActionBtn, { backgroundColor: '#EF444415' }]}
                  >
                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                    <Text style={[s.detailsActionTxt, { color: '#EF4444' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ── iOS Date/Time Picker Modal ──────────────────────────────────── */}
      {Platform.OS === 'ios' && (
        <Modal visible={!!iosPickerMode} transparent animationType="slide" onRequestClose={() => setIosPickerMode(null)}>
          <View style={s.iosPickerBackdrop}>
            <View style={[s.iosPickerSheet, { backgroundColor: sf }]}>
              {/* Toolbar */}
              <View style={[s.iosPickerToolbar, { borderBottomColor: bd }]}>
                <TouchableOpacity onPress={() => setIosPickerMode(null)} style={s.iosPickerBtn}>
                  <Text style={[s.iosPickerBtnTxt, { color: mt }]}>Cancel</Text>
                </TouchableOpacity>
                <View style={[s.iosPickerTitleWrap, { backgroundColor: '#3B82F610', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 }]}>
                  <Ionicons name={iosPickerMode === 'date' || iosPickerMode === 'filter' ? 'calendar-outline' : 'time-outline'} size={14} color="#3B82F6" style={{ marginRight: 6 }} />
                  <Text style={[s.iosPickerTitle, { color: tc }]}>{iosPickerMode === 'date' || iosPickerMode === 'filter' ? 'Select Date' : 'Select Time'}</Text>
                </View>
                <TouchableOpacity onPress={confirmIosPicker} style={s.iosPickerBtn}>
                  <Text style={[s.iosPickerBtnTxt, { color: '#3B82F6', fontWeight: '700' }]}>Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={iosTempDate}
                mode={iosPickerMode === 'filter' ? 'date' : (iosPickerMode || 'date')}
                display="spinner"
                is24Hour={false}
                onChange={(_, d) => { if (d) setIosTempDate(d); }}
                style={s.iosPickerWheel}
                textColor={tc}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

/* ── Styles ──────────────────────────────────────────────────────────────── */
const s = StyleSheet.create({
  root:   { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Header
  header:      { paddingHorizontal: 20, paddingBottom: 16 },
  headerInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  headerSub:   { fontSize: 13, marginTop: 2 },
  addBtn:      {},
  addGrad:     { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },

  // Tabs
  tabRow:       { flexDirection: 'row', borderRadius: 16, padding: 4, gap: 4 },
  tabBtn:       { flex: 1 },
  tabActive:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 4 },
  tabActiveTxt: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  tabInactive:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 9, paddingHorizontal: 4 },
  tabInactiveTxt: { fontSize: 12, fontWeight: '600' },

  // List
  list: { paddingTop: 18, paddingHorizontal: 18, paddingBottom: 120 },

  // Bottom Sheet
  sheetOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet:          { borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 12, paddingHorizontal: 20, maxHeight: '92%' },
  sheetHandle:    { width: 42, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 18 },
  sheetHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  sheetIconWrap:  { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sheetTitle:     { fontSize: 17, fontWeight: '800' },
  sheetSub:       { fontSize: 12, marginTop: 1 },
  sheetClose:     { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveBtn:        { height: 54, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  saveTxt:        { color: '#FFF', fontSize: 16, fontWeight: '700' },

  // iOS Picker modal
  iosPickerBackdrop:  { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  iosPickerSheet:     { borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  iosPickerToolbar:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  iosPickerBtn:       { paddingHorizontal: 8, paddingVertical: 4 },
  iosPickerBtnTxt:    { fontSize: 16 },
  iosPickerTitleWrap: { flexDirection: 'row', alignItems: 'center' },
  iosPickerTitle:     { fontSize: 14, fontWeight: '700' },
  iosPickerWheel:     { height: 220 },

  // Search & Filter
  filterContainer: { flexDirection: 'row', marginTop: 14, gap: 10 },
  searchBar:      { flex: 1, flexDirection: 'row', alignItems: 'center', height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12 },
  searchInput:    { flex: 1, fontSize: 14, fontWeight: '500', paddingVertical: 0 },
  filterBtn:      { width: 46, height: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  clearDateBtn:   { position: 'absolute', top: -5, right: -5, backgroundColor: '#FFF', borderRadius: 10 },

  // Details Sheet
  detailsSheet:     { borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40, maxHeight: '85%' },
  detailsHeader:    { flexDirection: 'row', alignItems: 'center', marginBottom: 20, marginTop: 10 },
  detailsDateBadge: { width: 64, height: 78, borderRadius: 18, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  detailsDateDay:   { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  detailsDateNum:   { color: '#FFF', fontSize: 28, fontWeight: '800' },
  detailsDateMon:   { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '700' },
  detailsTitle:     { fontSize: 20, fontWeight: '800', marginBottom: 6 },
  detailsTimeRow:   { flexDirection: 'row', alignItems: 'center' },
  detailsTimeText:  { fontSize: 15, fontWeight: '700', color: '#3B82F6' },
  divider:          { height: 1, marginVertical: 20, opacity: 0.5 },
  detailsGrid:      { gap: 16 },
  detItemWrap:      { flexDirection: 'row', alignItems: 'center' },
  detIconBox:       { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  detLabel:         { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  detValue:         { fontSize: 15, fontWeight: '700' },
  notesSection:     { marginTop: 24 },
  notesLabel:       { fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 2 },
  notesBox:         { padding: 16, borderRadius: 16, borderWidth: 1 },
  notesText:        { fontSize: 14, lineHeight: 22, fontWeight: '500' },
  detailsActions:   { flexDirection: 'row', gap: 12, marginTop: 30 },
  detailsActionBtn: { flex: 1, height: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  detailsActionTxt: { fontSize: 15, fontWeight: '700' },
});

/* ── Sub-components ──────────────────────────────────────────────────────── */
function DetailItem({ icon, label, value, tc, mt }) {
  return (
    <View style={s.detItemWrap}>
      <View style={[s.detIconBox, { backgroundColor: '#3B82F610' }]}>
        <Ionicons name={icon} size={18} color="#3B82F6" />
      </View>
      <View>
        <Text style={[s.detLabel, { color: mt }]}>{label}</Text>
        <Text style={[s.detValue, { color: tc }]}>{value}</Text>
      </View>
    </View>
  );
}
