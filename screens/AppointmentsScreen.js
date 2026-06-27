import React, { useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Modal, TextInput, Keyboard, Platform, TouchableWithoutFeedback, LayoutAnimation, UIManager } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { ThemeContext } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { API_ORIGIN } from '../utils/config';
import DateTimePicker from '@react-native-community/datetimepicker';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function AppointmentsScreen() {
  const { isDark } = useContext(ThemeContext);
  const { token } = useContext(AuthContext);
  const navigation = useNavigation();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('today'); // 'today' | 'pending' | 'confirmed' | 'past' | 'requests'
  // Track which tabs have been locally marked as seen so polling never reverts badge clearing
  const seenTabsRef = useRef(new Set());
  const [actingOn, setActingOn] = useState(null); // ID of appointment being accepted/declined
  const [requestModal, setRequestModal] = useState({ visible: false, appointmentId: null, action: 'change_date' });
  const [requestReason, setRequestReason] = useState('');
  const [proposedDate, setProposedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Keyboard listener — track height so modal card floats above keyboard
  useEffect(() => {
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
  const background = isDark ? '#0F172A' : '#F8FAFC';

  // Helper: is a UTC date string on today's local date?
  const isToday = useCallback((utcStr) => {
    if (!utcStr) return false;
    const d = new Date(utcStr);
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }, []);

  const fetchAppointments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${API_ORIGIN}/appointments/get`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const fetched = data.data.appointments || [];
        // Apply local seen-overrides so polling never reverts cleared badges
        setAppointments(fetched.map(item => {
          const now = new Date().getTime();
          const t = item.startTimeUtc ? new Date(item.startTimeUtc).getTime() : 0;
          const isPast = (item.status === 'confirmed' && t < now) || item.status === 'declined' || item.status === 'cancelled';
          const isTodayItem = item.status === 'confirmed' && isToday(item.startTimeUtc);
          const isReq = item.adjustmentRequest && item.adjustmentRequest.status === 'pending' && item.adjustmentRequest.requestedBy === 'user';

          let naturallySeen = item.isSeenByLawyer;
          
          // Apply local overrides: if we just marked a tab as seen, anything in that tab is now seen
          if (seenTabsRef.current.has('today') && isTodayItem) naturallySeen = true;
          if (seenTabsRef.current.has('pending') && item.status === 'pending') naturallySeen = true;
          if (seenTabsRef.current.has('confirmed') && item.status === 'confirmed' && !isPast) naturallySeen = true;
          if (seenTabsRef.current.has('past') && isPast) naturallySeen = true;
          if (seenTabsRef.current.has('requests') && isReq) naturallySeen = true;

          return { ...item, isSeenByLawyer: naturallySeen };
        }));
      }
    } catch (e) {
      console.warn("Appointments fetch error", e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [token, isToday]);

  useFocusEffect(
    useCallback(() => {
      fetchAppointments();
      const intervalId = setInterval(() => {
        fetchAppointments(true);
      }, 10000);
      return () => clearInterval(intervalId);
    }, [fetchAppointments])
  );

  const handleAction = async (id, action) => {
    setActingOn(id);
    try {
      const endpoint = action === 'accept' ? 'accept' : 'decline';
      const body = action === 'decline' ? JSON.stringify({ reason: 'Declined by lawyer' }) : null;
      
      const res = await fetch(`${API_ORIGIN}/appointments/${id}/${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body
      });

      if (res.ok) {
        // Refresh list
        fetchAppointments();
      } else {
        const errorData = await res.json();
        alert(errorData.message || 'Failed to process request');
      }
    } catch (e) {
      alert('Network error');
    } finally {
      setActingOn(null);
    }
  };

  const getFilteredData = () => {
    const now = new Date().getTime();
    return appointments.filter(a => {
      if (filter === 'today') {
        return a.status === 'confirmed' && isToday(a.startTimeUtc);
      }
      if (filter === 'requests') {
        return (
          a.adjustmentRequest &&
          a.adjustmentRequest.status === 'pending' &&
          a.adjustmentRequest.requestedBy === 'user'
        );
      }
      if (filter === 'pending') return a.status === 'pending';
      if (filter === 'confirmed') {
        const t = a.startTimeUtc ? new Date(a.startTimeUtc).getTime() : 0;
        return a.status === 'confirmed' && t >= now;
      }
      if (filter === 'past') {
        const t = a.startTimeUtc ? new Date(a.startTimeUtc).getTime() : 0;
        return (a.status === 'confirmed' && t < now) || a.status === 'declined' || a.status === 'cancelled';
      }
      return false;
    });
  };

  const unseenCounts = useMemo(() => {
    const counts = { today: 0, pending: 0, confirmed: 0, past: 0, requests: 0 };
    const now = new Date().getTime();
    
    appointments.forEach(item => {
      if (item.isSeenByLawyer === false) {
        const t = item.startTimeUtc ? new Date(item.startTimeUtc).getTime() : 0;
        const isPast = (item.status === 'confirmed' && t < now) || item.status === 'declined' || item.status === 'cancelled';
        const isReq = item.adjustmentRequest && item.adjustmentRequest.status === 'pending' && item.adjustmentRequest.requestedBy === 'user';
        const isTodayItem = item.status === 'confirmed' && isToday(item.startTimeUtc);

        if (isReq) {
          counts.requests++;
        }
        
        if (isPast) {
          counts.past++;
        } else if (isTodayItem) {
          counts.today++;
          counts.confirmed++;
        } else if (item.status === 'confirmed' && t >= now) {
          counts.confirmed++;
        } else if (item.status === 'pending') {
          counts.pending++;
        }
      }
    });
    return counts;
  }, [appointments, isToday]);

  const markSeen = useCallback(async (fKey) => {
    // Immediately register as locally seen so polling doesn't revert it
    seenTabsRef.current.add(fKey);

    if (!unseenCounts[fKey]) return;
    try {
      // Optimistic local update first
      setAppointments(prev => prev.map(item => {
        const t = item.startTimeUtc ? new Date(item.startTimeUtc).getTime() : 0;
        const now = new Date().getTime();
        const isPast = (item.status === 'confirmed' && t < now) || item.status === 'declined' || item.status === 'cancelled';
        const isReq = item.adjustmentRequest && item.adjustmentRequest.status === 'pending' && item.adjustmentRequest.requestedBy === 'user';
        const isTodayItem = item.status === 'confirmed' && isToday(item.startTimeUtc);
        
        let match = false;
        if (fKey === 'today' && isTodayItem) match = true;
        else if (fKey === 'requests' && isReq) match = true;
        else if (fKey === 'past' && isPast) match = true;
        else if (fKey === 'confirmed' && item.status === 'confirmed' && !isPast) match = true;
        else if (fKey === 'pending' && item.status === 'pending') match = true;

        if (match) return { ...item, isSeenByLawyer: true };
        return item;
      }));

      // Then persist to server
      await fetch(`${API_ORIGIN}/appointments/mark-seen`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ filter: fKey })
      });
    } catch (e) {
      console.warn("markSeen error", e);
    }
  }, [unseenCounts, token, isToday]);

  useEffect(() => {
    markSeen(filter);
  }, [filter, markSeen]);

  const incomingRequestsCount = unseenCounts.requests;

  const openRequestModal = (appointmentId, action) => {
    setRequestModal({ visible: true, appointmentId, action });
    setRequestReason('');
    setProposedDate(new Date());
  };

  const submitAdjustmentRequest = async () => {
    if (!requestReason.trim()) return;
    setRequesting(true);
    try {
      const payload = {
        action: requestModal.action,
        reason: requestReason.trim(),
      };
      if (requestModal.action === 'change_date') {
        const start = new Date(proposedDate);
        const end = new Date(start);
        end.setHours(start.getHours() + 1);
        payload.proposedStartTimeUtc = start.toISOString();
        payload.proposedEndTimeUtc = end.toISOString();
      }
      const res = await fetch(`${API_ORIGIN}/appointments/${requestModal.appointmentId}/request-adjustment`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!json.success) {
        alert(json.message || 'Failed to submit request');
      } else {
        setRequestModal({ visible: false, appointmentId: null, action: 'change_date' });
        fetchAppointments();
      }
    } catch (e) {
      alert('Network error');
    } finally {
      setRequesting(false);
    }
  };

  const respondIncomingRequest = async (id, decision) => {
    setActingOn(id + decision);
    try {
      const res = await fetch(`${API_ORIGIN}/appointments/${id}/respond-adjustment`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ decision })
      });
      const data = await res.json();
      if (!data.success) {
        alert(data.message || 'Failed to process request');
      } else {
        fetchAppointments();
      }
    } catch (e) {
      alert('Network error');
    } finally {
      setActingOn(null);
    }
  };

  const deletePastAppointment = async (id) => {
    setDeletingId(id);
    try {
      const res = await fetch(`${API_ORIGIN}/appointments/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!data.success) {
        alert(data.message || 'Failed to delete appointment');
      } else {
        fetchAppointments();
      }
    } catch (e) {
      alert('Network error');
    } finally {
      setDeletingId(null);
    }
  };

  const renderItem = ({ item }) => {
    const isPendingAct = actingOn === item._id;
    const dateObj = item.startTimeUtc ? new Date(item.startTimeUtc) : null;
    const dateStr = dateObj ? dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : 'No Date';
    const timeStr = dateObj ? dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

    const isRequestTab = filter === 'requests';
    const isTodayTab = filter === 'today';
    const adjustmentRequest = item.adjustmentRequest;
    const hasPendingAdjustment = adjustmentRequest?.status === 'pending';

    return (
      <View style={[styles.card, { backgroundColor: surface, borderColor: isTodayTab ? '#F59E0B' : border, shadowColor: isDark ? '#000' : '#E2E8F0', borderWidth: isTodayTab ? 1.5 : 1 }]}>
        {isTodayTab && (
          <View style={styles.todayBanner}>
            <Text style={styles.todayBannerText}>📅 Today's Appointment</Text>
          </View>
        )}
        <View style={styles.cardHeader}>
           <View style={{ flex: 1 }}>
              <Text style={[styles.clientName, { color: textColor }]}>{item.clientName}</Text>
              <Text style={[styles.clientEmail, { color: muted }]}>{item.clientEmail}</Text>
           </View>
           <View style={styles.statusBadge}>
              <Text style={[styles.statusText, { 
                color: item.status === 'pending' ? '#D97706' : item.status === 'confirmed' ? '#059669' : '#DC2626'
              }]}>{item.status.toUpperCase()}</Text>
           </View>
        </View>

        <View style={styles.cardBody}>
           <Ionicons name="calendar-outline" size={18} color={muted} style={{ marginRight: 8 }} />
           <Text style={[styles.dateTime, { color: textColor }]}>{dateStr} at {timeStr}</Text>
        </View>

        {item.notes ? (
           <View style={[styles.notesWrap, { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' }]}>
              <Text style={[styles.notesText, { color: muted }]}>"{item.notes}"</Text>
           </View>
        ) : null}

        {!isRequestTab && item.status === 'confirmed' && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.btn, styles.neutralBtn, hasPendingAdjustment && { opacity: 0.5 }]}
              disabled={hasPendingAdjustment}
              onPress={() => openRequestModal(item._id, 'change_date')}
            >
              <Text style={styles.neutralText}>Request Date Change</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.declineBtn, hasPendingAdjustment && { opacity: 0.5 }]}
              disabled={hasPendingAdjustment}
              onPress={() => openRequestModal(item._id, 'cancel')}
            >
              <Text style={styles.declineText}>Request Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
        {!isRequestTab && item.status === 'confirmed' && hasPendingAdjustment ? (
          <Text style={[styles.requestsSub, { color: muted, marginTop: 8 }]}>
            A request is already pending for this appointment.
          </Text>
        ) : null}

        {!isRequestTab && item.status === 'pending' && (
          <View style={styles.actionsRow}>
            <TouchableOpacity 
              style={[styles.btn, styles.declineBtn]}
              disabled={isPendingAct}
              onPress={() => handleAction(item._id, 'decline')}
            >
              <Text style={styles.declineText}>Decline</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.btn, styles.acceptBtn]}
              disabled={isPendingAct}
              onPress={() => handleAction(item._id, 'accept')}
            >
              {isPendingAct ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.acceptText}>Accept</Text>}
            </TouchableOpacity>
          </View>
        )}
        {isRequestTab && adjustmentRequest ? (
          <View style={styles.requestContent}>
            <Text style={[styles.requestMain, { color: textColor }]}>
              {adjustmentRequest.action === 'change_date' ? 'Date change requested by client' : 'Cancellation requested by client'}
            </Text>
            <Text style={[styles.requestsSub, { color: muted }]}>Reason: {adjustmentRequest.reason}</Text>
            {adjustmentRequest.action === 'change_date' && adjustmentRequest.proposedStartTimeUtc ? (
              <Text style={[styles.requestsSub, { color: muted }]}>
                Proposed: {new Date(adjustmentRequest.proposedStartTimeUtc).toLocaleString()}
              </Text>
            ) : null}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.btn, styles.declineBtn]}
                disabled={actingOn !== null}
                onPress={() => respondIncomingRequest(item._id, 'reject')}
              >
                <Text style={styles.declineText}>Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.acceptBtn]}
                disabled={actingOn !== null}
                onPress={() => respondIncomingRequest(item._id, 'accept')}
              >
                {actingOn === item._id + 'accept' ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.acceptText}>Accept</Text>}
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
        {filter === 'past' ? (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.btn, styles.deleteBtn]}
              disabled={deletingId === item._id}
              onPress={() => deletePastAppointment(item._id)}
            >
              {deletingId === item._id ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.deleteText}>Delete</Text>}
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 4, marginRight: 8 }}>
          <Ionicons name="chevron-back" size={24} color={textColor} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: textColor }]}>Consultations</Text>
      </View>

      <View style={styles.tabsWrap}>
        {['today', 'pending', 'confirmed', 'past', 'requests'].map(tab => {
          const uCount = unseenCounts[tab];
          const isActive = filter === tab;
          const isToday = tab === 'today';
          const activeColor = isToday ? '#F59E0B' : '#3B82F6';
          return (
            <TouchableOpacity 
              key={tab}
              style={[styles.tabBtn, styles.tabRow, isActive && [styles.tabActive, isToday && styles.tabActiveToday]]}
              onPress={() => setFilter(tab)}
            >
              <Text style={[
                styles.tabText, 
                { color: isActive ? activeColor : muted },
                isActive && { fontWeight: '700' }
              ]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
              {uCount > 0 ? (
                <View style={[styles.requestsBadge, isToday && { backgroundColor: '#F59E0B' }]}>
                  <Text style={styles.requestsBadgeText}>{uCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
           <ActivityIndicator size="large" color="#3B82F6" />
        </View>
      ) : (
        <FlatList
          data={getFilteredData()}
          keyExtractor={i => i._id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={[styles.empty, { borderColor: border }]}>
              <Ionicons name={filter === 'today' ? 'sunny-outline' : 'calendar-clear-outline'} size={48} color={muted} style={{ marginBottom: 16 }} />
              <Text style={[styles.emptyTitle, { color: textColor }]}>
                {filter === 'today' ? 'No appointments today' : 'No appointments found'}
              </Text>
              <Text style={[styles.emptyDesc, { color: muted }]}>
                {filter === 'today'
                  ? 'You have no confirmed consultations scheduled for today.'
                  : filter === 'requests'
                  ? 'There are no pending change/cancel requests right now.'
                  : `There are no ${filter} appointments right now.`}
              </Text>
            </View>
          }
        />
      )}

      {filter === 'requests' ? (
        <View style={[styles.requestsInfo, { borderColor: border, backgroundColor: surface }]}>
          <Ionicons name="information-circle-outline" size={16} color={muted} />
          <Text style={[styles.requestsInfoText, { color: muted }]}>
            In this tab you can see user requests for date change/cancellation and respond quickly.
          </Text>
        </View>
      ) : null}

      <Modal
        visible={requestModal.visible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          setRequestModal({ visible: false, appointmentId: null, action: 'change_date' });
        }}
      >
        {/* Outer wrapper: dark overlay fills top, card floats at bottom */}
        <View style={styles.modalBackdrop}>
          {/* Tap the dark area to dismiss keyboard */}
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={{ flex: 1 }} />
          </TouchableWithoutFeedback>

          {/* Card floats above keyboard — marginBottom = keyboard height */}
          <View style={[styles.modalCard, { backgroundColor: surface, borderColor: border, marginBottom: keyboardHeight }]}>
            <Text style={[styles.modalTitle, { color: textColor }]}>
              {requestModal.action === 'change_date' ? 'Request Date Change' : 'Request Cancel'}
            </Text>
            <TextInput
              value={requestReason}
              onChangeText={setRequestReason}
              placeholder="Write your reason..."
              placeholderTextColor={muted}
              style={[styles.reasonInput, { color: textColor, borderColor: border }]}
              multiline
            />
            {requestModal.action === 'change_date' ? (
              <View>
                <TouchableOpacity style={[styles.pickerBtn, { borderColor: border }]} onPress={() => setShowDatePicker(true)}>
                  <Text style={{ color: textColor }}>Date: {proposedDate.toLocaleDateString()}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.pickerBtn, { borderColor: border }]} onPress={() => setShowTimePicker(true)}>
                  <Text style={{ color: textColor }}>Time: {proposedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                </TouchableOpacity>
                {showDatePicker && (
                  <DateTimePicker
                    value={proposedDate}
                    mode="date"
                    display="default"
                    onChange={(e, d) => {
                      setShowDatePicker(false);
                      if (d) {
                        const next = new Date(proposedDate);
                        next.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
                        setProposedDate(next);
                      }
                    }}
                  />
                )}
                {showTimePicker && (
                  <DateTimePicker
                    value={proposedDate}
                    mode="time"
                    display="default"
                    onChange={(e, d) => {
                      setShowTimePicker(false);
                      if (d) {
                        const next = new Date(proposedDate);
                        next.setHours(d.getHours(), d.getMinutes(), 0, 0);
                        setProposedDate(next);
                      }
                    }}
                  />
                )}
              </View>
            ) : null}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancel]}
                onPress={() => {
                  Keyboard.dismiss();
                  setRequestModal({ visible: false, appointmentId: null, action: 'change_date' });
                }}
              >
                <Text style={styles.modalCancelText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, styles.modalSubmit]} onPress={submitAdjustmentRequest} disabled={requesting || !requestReason.trim()}>
                {requesting ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.modalSubmitText}>Send Request</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: 24, paddingBottom: 16, flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, flex: 1 },
  
  tabsWrap: { flexDirection: 'row', paddingHorizontal: 16, marginBottom: 16, gap: 16 },
  tabBtn: { paddingBottom: 8 },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#3B82F6' },
  tabActiveToday: { borderBottomColor: '#F59E0B' },
  todayBanner: { backgroundColor: '#FEF3C7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 12, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center' },
  todayBannerText: { color: '#92400E', fontWeight: '700', fontSize: 12 },
  tabText: { fontSize: 15, fontWeight: '600' },
  requestsBadge: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  requestsBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },

  list: { paddingHorizontal: 24, paddingBottom: 120 },
  
  card: { borderRadius: 20, borderWidth: 1, padding: 20, marginBottom: 16, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 4 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  clientName: { fontSize: 18, fontWeight: '700', marginBottom: 2 },
  clientEmail: { fontSize: 14 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.05)' },
  statusText: { fontSize: 11, fontWeight: '800' },
  
  cardBody: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  dateTime: { fontSize: 15, fontWeight: '600' },
  
  notesWrap: { padding: 12, borderRadius: 12, marginBottom: 16, borderLeftWidth: 3, borderLeftColor: '#E2E8F0' },
  notesText: { fontSize: 14, fontStyle: 'italic' },
  
  actionsRow: { flexDirection: 'row', gap: 12 },
  btn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  declineBtn: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  declineText: { color: '#DC2626', fontWeight: '700', fontSize: 14 },
  neutralBtn: { backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE' },
  neutralText: { color: '#1D4ED8', fontWeight: '700', fontSize: 14 },
  acceptBtn: { backgroundColor: '#3B82F6' },
  acceptText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  deleteBtn: { backgroundColor: '#334155' },
  deleteText: { color: '#FFF', fontWeight: '700', fontSize: 14 },

  empty: { marginTop: 40, alignItems: 'center', padding: 40, borderWidth: 1, borderStyle: 'dashed', borderRadius: 20 },
  emptyTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptyDesc: { fontSize: 14, textAlign: 'center' },
  requestsInfo: { marginHorizontal: 24, marginBottom: 10, borderWidth: 1, borderRadius: 12, padding: 10, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  requestsInfoText: { flex: 1, fontSize: 12, lineHeight: 18 },
  requestContent: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12 },
  requestsSub: { fontSize: 12 },
  requestMain: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  // justifyContent removed — layout controlled via flex:1 overlay + marginBottom on card
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  reasonInput: { borderWidth: 1, borderRadius: 10, padding: 10, minHeight: 86, textAlignVertical: 'top', marginBottom: 10 },
  pickerBtn: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 8 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  modalBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  modalCancel: { backgroundColor: '#E2E8F0' },
  modalCancelText: { color: '#0F172A', fontWeight: '700' },
  modalSubmit: { backgroundColor: '#3B82F6' },
  modalSubmitText: { color: '#FFF', fontWeight: '700' }
});
