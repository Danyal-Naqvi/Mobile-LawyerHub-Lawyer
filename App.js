import React, { useContext } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, ThemeContext } from './context/ThemeContext';
import { AuthProvider, AuthContext } from './context/AuthContext';
import { usePushNotifications } from './hooks/usePushNotifications';
import { API_ORIGIN } from './utils/config';

// Screens
import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import DashboardScreen from './screens/DashboardScreen';
import AppointmentsScreen from './screens/AppointmentsScreen';
import ChatsListScreen from './screens/ChatsListScreen';
import ChatDetailScreen from './screens/ChatDetailScreen';
import ConsultationDetailScreen from './screens/ConsultationDetailScreen';
import ProfileScreen from './screens/ProfileScreen';
import AvailabilityScreen from './screens/AvailabilityScreen';
import KYCScreen from './screens/KYCScreen';
import NotificationsScreen from './screens/NotificationsScreen';
import { navigationRef } from './utils/navigationRef';
import CustomTabBar from './components/CustomTabBar';
import AIChatScreen from './screens/AIChatScreen';
import BooksScreen from './screens/BooksScreen';
import BookDetailScreen from './screens/BookDetailScreen';
import UserProfileScreen from './screens/UserProfileScreen';
import HearingsScreen from './screens/HearingsScreen';
import CaseFilesScreen from './screens/CaseFilesScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const ProfileStack = createNativeStackNavigator();

import EditProfileScreen from './screens/EditProfileScreen';

function ProfileNavigator() {
  return (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name="ProfileMain" component={ProfileScreen} />
      <ProfileStack.Screen name="Availability" component={AvailabilityScreen} />
      <ProfileStack.Screen name="KYC" component={KYCScreen} />
      <ProfileStack.Screen name="EditProfile" component={EditProfileScreen} />
    </ProfileStack.Navigator>
  );
}

function MainTabs() {
  const { isDark } = useContext(ThemeContext);
  
  return (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} isDark={isDark} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="AIChatTab" component={AIChatScreen} />
      <Tab.Screen name="Chats" component={ChatsListScreen} />
      <Tab.Screen name="Hearings" component={HearingsScreen} />
      <Tab.Screen name="BookStoreTab" component={BooksScreen} />
      <Tab.Screen name="Appointments" component={AppointmentsScreen} />
      <Tab.Screen name="CaseFiles" component={CaseFilesScreen} />
      <Tab.Screen name="Profile" component={ProfileNavigator} />
    </Tab.Navigator>
  );
}

function NavigationWrapper() {
  const { user, loading } = useContext(AuthContext);
  const { isDark } = useContext(ThemeContext);

  usePushNotifications(`${API_ORIGIN}/lawyers/push-token`);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' }]}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }


  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          // Auth Stack
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        ) : (
          // Main Stack
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen name="ChatDetail" component={ChatDetailScreen} />
            <Stack.Screen name="ConsultationDetail" component={ConsultationDetailScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="BookDetail" component={BookDetailScreen} />
            <Stack.Screen name="UserProfile" component={UserProfileScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <NavigationWrapper />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  }
});
