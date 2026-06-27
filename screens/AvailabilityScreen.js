import React, { useContext, useEffect, useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Switch, 
  Alert, 
  ActivityIndicator,
  FlatList,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';

const DAYS = [
  { label: 'S', value: 0, full: 'Sunday' },
  { label: 'M', value: 1, full: 'Monday' },
  { label: 'T', value: 2, full: 'Tuesday' },
  { label: 'W', value: 3, full: 'Wednesday' },
  { label: 'T', value: 4, full: 'Thursday' },
  { label: 'F', value: 5, full: 'Friday' },
  { label: 'S', value: 6, full: 'Saturday' },
];

export default function AvailabilityScreen({ navigation }) {
  const { isDark } = useContext(ThemeContext);
  const { token, user } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [slots, setSlots] = useState([]);

  // Form State
  const [selectedDays, setSelectedDays] = useState([]);
  const [isFullDay, setIsFullDay] = useState(false);
  const [startTime, setStartTime] = useState(new Date(new Date().setHours(9, 0, 0, 0)));
  const [endTime, setEndTime] = useState(new Date(new Date().setHours(17, 0, 0, 0)));

  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? '#334155' : '#E2E8F0';
  const accent = '#4F46E5';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  const fetchSlots = useCallback(async () => {
    try {
      if (!user?._id) return;
      const res = await fetch(`${API_ORIGIN}/lawyers/${user._id}/availability`);
      if (res.ok) {
        const data = await res.json();
        setSlots(data.data.slots || []);
      }
    } catch (e) {
      console.warn("Fetch availability error", e);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchSlots();
    }, [fetchSlots])
  );

  const toggleDay = (val) => {
    if (selectedDays.includes(val)) {
      setSelectedDays(selectedDays.filter(d => d !== val));
    } else {
      setSelectedDays([...selectedDays, val]);
    }
  };

  const handleSave = async () => {
    if (selectedDays.length === 0) {
      Alert.alert("Error", "Please select at least one day.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type: 'recurring_day',
        isFullDay,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };

      payload.dayOfWeek = selectedDays;
      if (!isFullDay) {
        payload.startTime = startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        payload.endTime = endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      }

      const res = await fetch(`${API_ORIGIN}/lawyers/availability`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setSelectedDays([]);
        fetchSlots();
        Alert.alert("Success", "Availability updated!");
      } else {
        const data = await res.json();
        Alert.alert("Error", data.message || "Failed to save.");
      }
    } catch (e) {
      Alert.alert("Error", "Network error.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/availability/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) fetchSlots();
    } catch (e) { console.warn(e); }
  };

  const formatTime = (date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={textColor} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: textColor }]}>Availability Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
          <View style={styles.section}>
            <Text style={[styles.label, { color: muted }]}>REPEAT ON</Text>
            <View style={styles.daysRow}>
              {DAYS.map(d => (
                <TouchableOpacity 
                  key={d.value} 
                  onPress={() => toggleDay(d.value)}
                  style={[styles.dayCircle, selectedDays.includes(d.value) && { backgroundColor: accent }]}
                >
                  <Text style={[styles.dayLetter, selectedDays.includes(d.value) && { color: '#FFF' }]}>{d.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={[styles.label, { color: muted }]}>AVAILABLE 24 HOURS</Text>
              <Switch 
                value={isFullDay} 
                onValueChange={setIsFullDay} 
                trackColor={{ true: accent }}
              />
            </View>
          </View>

          {!isFullDay && (
            <View style={styles.section}>
              <Text style={[styles.label, { color: muted }]}>TIME FRAME</Text>
              <View style={styles.rowBetween}>
                <TouchableOpacity onPress={() => setShowStartPicker(true)} style={[styles.timeInput, { borderColor: border }]}>
                  <Text style={{ color: textColor }}>{formatTime(startTime)}</Text>
                </TouchableOpacity>
                <Text style={{ color: muted }}>to</Text>
                <TouchableOpacity onPress={() => setShowEndPicker(true)} style={[styles.timeInput, { borderColor: border }]}>
                  <Text style={{ color: textColor }}>{formatTime(endTime)}</Text>
                </TouchableOpacity>
              </View>
              {showStartPicker && (
                <DateTimePicker 
                  value={startTime} mode="time" 
                  onChange={(e, d) => { setShowStartPicker(false); if(d) setStartTime(d); }} 
                />
              )}
              {showEndPicker && (
                <DateTimePicker 
                  value={endTime} mode="time" 
                  onChange={(e, d) => { setShowEndPicker(false); if(d) setEndTime(d); }} 
                />
              )}
            </View>
          )}

          <TouchableOpacity onPress={handleSave} style={styles.saveBtn} disabled={saving}>
             <LinearGradient colors={['#4F46E5', '#3730A3']} style={styles.saveGradient}>
                {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Save Availability</Text>}
             </LinearGradient>
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionTitle, { color: textColor }]}>Current Schedule</Text>
        {slots.map(slot => (
          <View key={slot._id} style={[styles.slotItem, { backgroundColor: surface, borderColor: border }]}>
            <View>
              <Text style={[styles.slotName, { color: textColor }]}>
                {slot.type === 'recurring_day' ? DAYS[slot.dayOfWeek].full : new Date(slot.startTimeUtc).toLocaleDateString()}
              </Text>
              <Text style={[styles.slotSub, { color: muted }]}>
                {slot.isFullDay ? 'Available 24 Hours' : `${slot.startTime || new Date(slot.startTimeUtc).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})} - ${slot.endTime || new Date(slot.endTimeUtc).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}`}
              </Text>
            </View>
            <TouchableOpacity onPress={() => handleDelete(slot._id)}>
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 20, borderBottomWidth: 1 },
  backBtn: { marginRight: 16 },
  title: { fontSize: 20, fontWeight: '700' },
  scroll: { padding: 20 },
  card: { padding: 20, borderRadius: 24, borderWidth: 1, marginBottom: 30 },
  label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 12 },
  section: { marginBottom: 24 },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCircle: { width: 36, height: 36, borderRadius: 18, borderWith: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' },
  dayLetter: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeInput: { width: '42%', height: 48, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  saveBtn: { marginTop: 10, borderRadius: 16, overflow: 'hidden' },
  saveGradient: { height: 56, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginBottom: 15 },
  slotItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 10 },
  slotName: { fontSize: 15, fontWeight: '700' },
  slotSub: { fontSize: 13, marginTop: 2 }
});
