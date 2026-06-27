import React, { useState, useRef, useEffect, useContext, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  Animated,
  ActivityIndicator,
  ScrollView,
  Modal,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as Animatable from "react-native-animatable";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { ThemeContext } from "../context/ThemeContext";
import { AuthContext } from "../context/AuthContext";
import { useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_ORIGIN } from "../utils/config";
import { LAW_EXPERTISES } from "../utils/constants";

const { width, height } = Dimensions.get("window");

export default function EditProfileScreen() {
  const navigation = useNavigation();
  const formRef = useRef(null);
  const { isDark } = useContext(ThemeContext);
  const { token } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [bio, setBio] = useState("");
  const [description, setDescription] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [officeAddress, setOfficeAddress] = useState("");
  const [practiceAreas, setPracticeAreas] = useState([]);
  const [photo, setPhoto] = useState(null);

  const [isExpertiseModalOpen, setIsExpertiseModalOpen] = useState(false);

  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const surface = isDark ? '#1E293B' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const accent = '#3B82F6';
  const background = isDark ? '#0F172A' : '#F8FAFC';

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/lawyers/get`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        const u = data.data.lawyer;
        setName(u.name || "");
        setUsername(u.username || "");
        setEmail(u.email || "");
        setPhone(u.phone || "");
        setCountry(u.country || "");
        setCity(u.city || "");
        setBio(u.bio || "");
        setDescription(u.description || "");
        setExperienceYears(String(u.experienceYears || "0"));
        setOfficeAddress(u.officeAddress || "");
        setPracticeAreas(u.practiceAreas || []);
        setPhoto(u.profilePhotoUrl ? (u.profilePhotoUrl.startsWith('http') ? u.profilePhotoUrl : `${API_ORIGIN}/${u.profilePhotoUrl}`) : null);
      }
    } catch (e) {
      console.warn("Edit Profile fetch error", e);
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled) {
      setPhoto(result.assets[0].uri);
    }
  };

  const handleSave = async (customAreas = null) => {
    if (!name.trim()) {
      Alert.alert("Validation", "Name is required.");
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('username', username.trim().toLowerCase());
      formData.append('phone', phone.trim());
      formData.append('country', country.trim());
      formData.append('city', city.trim());
      formData.append('bio', bio.trim());
      formData.append('description', description.trim());
      formData.append('experienceYears', experienceYears.trim());
      formData.append('officeAddress', officeAddress.trim());

      const areasToSave = customAreas || practiceAreas;
      areasToSave.forEach(area => formData.append('practiceAreas[]', area));

      if (photo && photo.startsWith('file://')) {
        const filename = photo.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : `image`;
        formData.append('profilePhoto', { uri: photo, name: filename, type });
      }

      const res = await fetch(`${API_ORIGIN}/lawyers/update`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          'Accept': 'application/json',
        },
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        if (!customAreas) {
           Alert.alert("Success", "Profile updated successfully.");
           navigation.goBack();
        }
      } else {
        Alert.alert("Error", data.message || "Failed to update profile.");
      }
    } catch (err) {
      Alert.alert("Error", "Network error during update.");
    } finally {
      setSaving(false);
    }
  };

  const toggleExpertise = (item) => {
    if (practiceAreas.includes(item)) {
       setPracticeAreas(s => s.filter(i => i !== item));
    } else {
       setPracticeAreas(s => [...s, item]);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: background, justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color={accent} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={24} color={textColor} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: textColor }]}>Edit Professional Profile</Text>
            <View style={{ width: 40 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            <TouchableOpacity onPress={pickImage} style={styles.avatarSection}>
                <View style={[styles.avatarWrapper, { borderColor: accent }]}>
                    {photo ? <Image source={{ uri: photo }} style={styles.avatar} /> : <View style={[styles.avatarPlaceholder, { backgroundColor: surface }]}><Ionicons name="camera" size={30} color={muted} /></View>}
                    <View style={styles.editBadge}><Ionicons name="pencil" size={14} color="#FFF" /></View>
                </View>
                <Text style={[styles.changePhotoText, { color: accent }]}>Change Profile Photo</Text>
            </TouchableOpacity>

            <View style={styles.form}>
                <View style={[styles.inputGroup, { flexDirection: 'row', gap: 15 }]}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.label, { color: muted }]}>Full Name</Text>
                        <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor }]} value={name} onChangeText={setName} />
                    </View>
                    <View style={{ width: 100 }}>
                        <Text style={[styles.label, { color: muted }]}>Experience</Text>
                        <TextInput 
                          style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor, textAlign: 'center' }]} 
                          value={experienceYears} 
                          onChangeText={setExperienceYears} 
                          keyboardType="number-pad" 
                          placeholder="Yrs"
                        />
                    </View>
                </View>

                <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: muted }]}>Username</Text>
                    <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor }]} value={username} onChangeText={setUsername} autoCapitalize="none" />
                </View>

                <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: muted }]}>Phone Number</Text>
                    <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor }]} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                </View>

                <View style={styles.row}>
                    <View style={[styles.inputGroup, { flex: 1, marginRight: 10 }]}>
                        <Text style={[styles.label, { color: muted }]}>Country</Text>
                        <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor }]} value={country} onChangeText={setCountry} />
                    </View>
                    <View style={[styles.inputGroup, { flex: 1 }]}>
                        <Text style={[styles.label, { color: muted }]}>City</Text>
                        <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor }]} value={city} onChangeText={setCity} />
                    </View>
                </View>

                <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: muted }]}>Office Location Address</Text>
                    <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor }]} value={officeAddress} onChangeText={setOfficeAddress} placeholder="e.g. Suite 12, Liberty Building" />
                </View>

                <View style={styles.inputGroup}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                       <Text style={[styles.label, { color: muted, marginBottom: 0 }]}>Practice Areas</Text>
                       <TouchableOpacity onPress={() => setIsExpertiseModalOpen(true)}><Text style={{ color: accent, fontSize: 12, fontWeight: '800' }}>EDIT LIST</Text></TouchableOpacity>
                    </View>
                    <View style={styles.chipContainer}>
                        {practiceAreas.map(area => (
                            <View key={area} style={[styles.chip, { backgroundColor: accent + '10' }]}><Text style={{ color: accent, fontSize: 13, fontWeight: '700' }}>{area}</Text></View>
                        ))}
                    </View>
                </View>

                <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: muted }]}>Small Bio</Text>
                    <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor, height: 80, textAlignVertical: 'top', paddingTop: 10 }]} value={bio} onChangeText={setBio} multiline />
                </View>

                <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: muted }]}>Professional Description</Text>
                    <TextInput style={[styles.input, { backgroundColor: surface, borderColor: border, color: textColor, height: 150, textAlignVertical: 'top', paddingTop: 10 }]} value={description} onChangeText={setDescription} multiline />
                </View>

                <TouchableOpacity style={styles.saveBtn} onPress={() => handleSave()} disabled={saving}>
                    <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}>
                        {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnText}>Apply Changes</Text>}
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Expertise Modal */}
      <Modal visible={isExpertiseModalOpen} animationType="slide" transparent>
          <View style={styles.modalBackdrop}>
              <View style={[styles.modalSheet, { backgroundColor: surface }]}>
                  <View style={styles.modalHeader}>
                      <Text style={[styles.headerTitle, { color: textColor }]}>Select Expertise</Text>
                      <TouchableOpacity onPress={() => setIsExpertiseModalOpen(false)}><Ionicons name="close" size={24} color={muted} /></TouchableOpacity>
                  </View>
                  <FlatList 
                      data={LAW_EXPERTISES}
                      keyExtractor={it => it}
                      renderItem={({ item }) => (
                          <TouchableOpacity 
                            style={[styles.expertItem, { borderBottomColor: border, backgroundColor: practiceAreas.includes(item) ? accent + '10' : 'transparent' }]} 
                            onPress={() => toggleExpertise(item)}
                          >
                              <Text style={[styles.expertItemText, { color: practiceAreas.includes(item) ? accent : textColor }]}>{item}</Text>
                              {practiceAreas.includes(item) && <Ionicons name="checkmark-circle" size={20} color={accent} />}
                          </TouchableOpacity>
                      )}
                  />
                  <TouchableOpacity style={[styles.saveBtn, { marginTop: 20 }]} onPress={() => setIsExpertiseModalOpen(false)}>
                      <LinearGradient colors={[accent, '#2563EB']} style={styles.btnGradient}><Text style={styles.btnText}>Done</Text></LinearGradient>
                  </TouchableOpacity>
              </View>
          </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  scroll: { paddingBottom: 40 },
  avatarSection: { alignItems: 'center', marginVertical: 20 },
  avatarWrapper: { width: 110, height: 110, borderRadius: 36, borderWidth: 3, position: 'relative' },
  avatar: { width: '100%', height: '100%', borderRadius: 32 },
  avatarPlaceholder: { width: '100%', height: '100%', borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  editBadge: { position: 'absolute', bottom: -5, right: -5, width: 28, height: 28, borderRadius: 10, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFF' },
  changePhotoText: { marginTop: 12, fontSize: 14, fontWeight: '700' },
  form: { paddingHorizontal: 20 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 12, fontWeight: '800', marginBottom: 8, letterSpacing: 0.5, textTransform: 'uppercase' },
  input: { height: 56, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row' },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  saveBtn: { height: 60, borderRadius: 20, overflow: 'hidden', marginTop: 10 },
  btnGradient: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#FFF', fontSize: 17, fontWeight: '800' },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { height: height * 0.75, borderTopLeftRadius: 36, borderTopRightRadius: 36, padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  expertItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 18, paddingHorizontal: 12, borderBottomWidth: 1, borderRadius: 12 },
  expertItemText: { fontSize: 16, fontWeight: '700' },
});
