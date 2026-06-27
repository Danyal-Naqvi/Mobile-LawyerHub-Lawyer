import React, { useRef, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Dimensions, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const VISIBLE_TABS = 6;
const TAB_BAR_WIDTH = width * 0.96;
const HORIZONTAL_PADDING = 10;
const TAB_ITEM_WIDTH = (TAB_BAR_WIDTH - HORIZONTAL_PADDING * 2) / VISIBLE_TABS;

export default function CustomTabBar({ state, descriptors, navigation, isDark }) {
  const insets = useSafeAreaInsets();
  const background = isDark ? '#222736' : '#FFFFFF';
  const inactiveColor = isDark ? '#64748B' : '#94A3B8';
  const scrollRef = useRef(null);

  const icons = {
    Dashboard: 'home',
    AIChatTab: 'hardware-chip',
    Chats: 'chatbubbles',
    Hearings: 'hammer',
    BookStoreTab: 'book',
    Appointments: 'calendar',
    CaseFiles: 'briefcase',
    Profile: 'person',
  };

  // Auto-scroll so the active tab is always visible (must be before any early return)
  useEffect(() => {
    if (scrollRef.current) {
      const activeIndex = state.index;
      const scrollTo = activeIndex * TAB_ITEM_WIDTH - (TAB_BAR_WIDTH / 2 - TAB_ITEM_WIDTH / 2);
      scrollRef.current.scrollTo({ x: Math.max(0, scrollTo), animated: true });
    }
  }, [state.index]);

  const currentRouteName = state.routes[state.index].name;
  if (currentRouteName === 'AIChatTab' || currentRouteName === 'Profile' || currentRouteName === 'Appointments') return null;

  return (
    <View style={[styles.outerContainer, { paddingBottom: insets.bottom + 10 }]}>
      <View style={[styles.container, { backgroundColor: background, shadowColor: isDark ? '#000' : '#CBD5E1' }]}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEnabled={state.routes.length > VISIBLE_TABS}
          contentContainerStyle={styles.scrollContent}
          bounces={false}
          decelerationRate="fast"
        >
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = state.index === index;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <TouchableOpacity
                key={index}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                testID={options.tabBarTestID}
                onPress={onPress}
                style={styles.tabItem}
                activeOpacity={0.8}
              >
                {isFocused ? (
                  <Animatable.View animation="pulse" duration={500} style={styles.activeIconWrapper}>
                    <LinearGradient
                      colors={['#3B82F6', '#2563EB']}
                      style={styles.activeGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name={icons[route.name] || 'ellipse'} size={24} color="#FFF" />
                    </LinearGradient>
                  </Animatable.View>
                ) : (
                  <Ionicons name={`${icons[route.name] || 'ellipse'}-outline`} size={24} color={inactiveColor} />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    width: TAB_BAR_WIDTH,
    height: 70,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 20,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 15,
    overflow: 'hidden',
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
  },
  tabItem: {
    width: TAB_ITEM_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    height: 70,
  },
  activeIconWrapper: {
    width: 50,
    height: 50,
    borderRadius: 16,
    transform: [{ translateY: -12 }],
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 10,
  },
  activeGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
