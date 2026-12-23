
/**
 * LIFE'S ART STAFF
 * CUSTOM TAB BAR
 * File: app/(tabs)/_layout.tsx
 *
 * THEME CONTEXT — LIGHT / DARK
 *
 * SPRING ANIMATED PRESENCE FAB
 * - Facial Recognition
 * - QR Code
 * - Manual Attendance
 *
 * CENTRAL ICON: FINGERPRINT
 * LABEL: PRÉSENCE
 *
 * Features:
 * - Individual spring animations
 * - Staggered appearance
 * - Scale + Fade + Translation
 * - Smooth closing animation
 * - Rotating central FAB
 * - Safe Area compatible
 */

import React, {
  useMemo,
  useState,
  useEffect,
  useRef,
} from 'react';

import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  Animated,
  Easing,
  Pressable,
} from 'react-native';

import { Tabs, useRouter } from 'expo-router';

import {
  Ionicons,
  Feather,
} from '@expo/vector-icons';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../contexts/ThemeContext';

// ==========================================
// TYPES
// ==========================================

type MenuAction = {
  id: string;
  label: string;
  icon: string;
  library: 'ion' | 'material';
  color: string;
  x: number;
  y: number;
  route: string;
};

// ==========================================
// MAIN LAYOUT
// ==========================================

export default function TabsLayout() {
  const router = useRouter();

  const insets = useSafeAreaInsets();

  const { isDark, colors } = useTheme();

  const [menuOpen, setMenuOpen] = useState(false);

  const mounted = useRef(true);

  // ========================================
  // ANIMATION VALUES
  // ========================================

  const fabAnimation = useRef(
    new Animated.Value(0)
  ).current;

  const menuAnimations = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  const animationSequence = useRef<Animated.CompositeAnimation | null>(
    null
  );

  // ========================================
  // FAB ROTATION
  // ========================================

  const rotate = fabAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  // ========================================
  // CLEANUP
  // ========================================

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      animationSequence.current?.stop();
      fabAnimation.stopAnimation();

      menuAnimations.forEach(value => {
        value.stopAnimation();
      });
    };
  }, []);

  // ========================================
  // OPEN MENU
  // ========================================

  const openMenu = () => {
    animationSequence.current?.stop();

    setMenuOpen(true);

    menuAnimations.forEach(value => {
      value.stopAnimation();
      value.setValue(0);
    });

    fabAnimation.stopAnimation();

    Animated.spring(fabAnimation, {
      toValue: 1,
      friction: 7,
      tension: 65,
      useNativeDriver: true,
    }).start();

    const animations = menuAnimations.map((value, index) => {
      return Animated.sequence([
        Animated.delay(index * 75),

        Animated.spring(value, {
          toValue: 1,
          friction: 5,
          tension: 90,
          overshootClamping: false,
          useNativeDriver: true,
        }),
      ]);
    });

    animationSequence.current = Animated.parallel(animations);

    animationSequence.current.start();
  };

  // ========================================
  // CLOSE MENU
  // ========================================

  const closeMenu = (callback?: () => void) => {
    animationSequence.current?.stop();

    const closeAnimations = menuAnimations.map((value, index) => {
      return Animated.timing(value, {
        toValue: 0,
        duration: 130 + index * 20,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      });
    });

    Animated.parallel([
      ...closeAnimations,

      Animated.spring(fabAnimation, {
        toValue: 0,
        friction: 8,
        tension: 75,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished || !mounted.current) {
        return;
      }

      setMenuOpen(false);

      if (callback) {
        callback();
      }
    });
  };

  // ========================================
  // TOGGLE MENU
  // ========================================

  const toggleMenu = () => {
    if (menuOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  // ========================================
  // TAB BAR DIMENSIONS
  // ========================================

  const bottomInset = Math.max(insets.bottom, 12);

  const tabHeight = 75 + bottomInset;

  // ========================================
  // THEME
  // ========================================

  const themeStyles = useMemo(() => {
    return {
      background: isDark ? '#000000' : '#FFFFFF',

      card: isDark ? '#111111' : '#FFFFFF',

      border: isDark ? '#292929' : '#EAECF0',

      active: colors.primary,

      inactive: isDark ? '#999999' : '#8E94A1',

      label: isDark ? '#FFFFFF' : '#555B66',

      fabBorder: isDark ? '#292929' : '#F1F2F4',

      fabIcon: isDark ? '#F4C542' : '#D9A900',

      menuBackground: isDark ? '#202020' : '#FFFFFF',

      menuText: isDark ? '#FFFFFF' : '#202124',

      shadow: '#000000',
    };
  }, [isDark, colors]);

  const styles = useMemo(
    () => createStyles(themeStyles),
    [themeStyles]
  );

  // ========================================
  // MENU ACTIONS
  // ========================================

  const menuActions: MenuAction[] = [
    {
      id: 'facial',
      label: 'Faciale',
      icon: 'scan-outline',
      library: 'ion',
      color: '#2196F3',
      x: -80,
      y: -55,
      route: '/attendance/facial',
    },

    {
      id: 'qrcode',
      label: 'QR Code',
      icon: 'qr-code-outline',
      library: 'ion',
      color: '#16A36A',
      x: 0,
      y: -75,
      route: '/attendance/qrcode',
    },

    {
      id: 'manual',
      label: 'Manuel',
      icon: 'hand-left-outline',
      library: 'ion',
      color: '#9C6ADE',
      x: 80,
      y: -55,
      route: '/attendance/manual',
    },
  ];

  // ========================================
  // RENDER MENU ICON
  // ========================================

  const renderMenuIcon = (
    item: MenuAction,
    index: number
  ) => {
    const animation = menuAnimations[index];

    const translateX = animation.interpolate({
      inputRange: [0, 1],
      outputRange: [0, item.x],
    });

    const translateY = animation.interpolate({
      inputRange: [0, 1],
      outputRange: [25, item.y],
    });

    const scale = animation.interpolate({
      inputRange: [0, 0.65, 1],
      outputRange: [0.15, 1.12, 1],
    });

    const opacity = animation.interpolate({
      inputRange: [0, 0.15, 1],
      outputRange: [0, 0.35, 1],
    });

    return (
      <Animated.View
        key={item.id}
        pointerEvents={menuOpen ? 'auto' : 'none'}
        style={[
          styles.menuItemPosition,
          {
            transform: [
              { translateX },
              { translateY },
              { scale },
            ],
            opacity,
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.75}
          style={styles.menuAction}
          onPress={() => {
            closeMenu(() => {
              router.push(item.route as any);
            });
          }}
        >
          <View
            style={[
              styles.menuIconCircle,
              {
                borderColor: item.color,
              },
            ]}
          >
            <Ionicons
              name={item.icon as any}
              size={27}
              color={item.color}
            />
          </View>

          <View style={styles.menuLabelContainer}>
            <Text style={styles.menuLabel}>
              {item.label}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  // ========================================
  // UI
  // ========================================

  return (
    <View style={styles.root}>

      {/* NAVIGATION TABS */}

      <Tabs
        detachInactiveScreens={false}
        screenOptions={{
          headerShown: false,

          sceneStyle: {
            flex: 1,
          },

          tabBarActiveTintColor: themeStyles.active,

          tabBarInactiveTintColor: themeStyles.inactive,

          tabBarStyle: [
            styles.tabBar,
            {
              height: tabHeight,
              paddingBottom: bottomInset,
            },
          ],

          tabBarLabelStyle: styles.tabLabel,

          tabBarIconStyle: styles.tabIcon,
        }}
      >

        {/* ACCUEIL */}

        <Tabs.Screen
          name="index"
          options={{
            title: 'Accueil',

            tabBarIcon: ({ color }) => (
              <Ionicons
                name="grid"
                size={22}
                color={color}
              />
            ),
          }}
        />

        {/* EMPLOYÉS */}

        <Tabs.Screen
          name="employees"
          options={{
            title: 'Employés',

            tabBarIcon: ({ color }) => (
              <Ionicons
                name="people-outline"
                size={24}
                color={color}
              />
            ),
          }}
        />

        {/* PRÉSENCE — TAB CACHÉ */}

        <Tabs.Screen
          name="attendance"
          options={{
            title: 'Présence',
            tabBarIcon: () => null,
            tabBarLabel: () => null,
            tabBarButton: () => null,
          }}
        />

        {/* HISTORIQUE */}

        <Tabs.Screen
          name="history"
          options={{
            title: 'Historique',

            tabBarIcon: ({ color }) => (
              <Feather
                name="clock"
                size={22}
                color={color}
              />
            ),
          }}
        />

        {/* PARAMÈTRES */}

        <Tabs.Screen
          name="settings"
          options={{
            title: 'Paramètres',

            tabBarIcon: ({ color }) => (
              <Feather
                name="settings"
                size={22}
                color={color}
              />
            ),
          }}
        />

      </Tabs>

      {/* PRESENCE MENU OVERLAY */}

      <View
        pointerEvents="box-none"
        style={[
          styles.fabWrap,
          {
            height: tabHeight,
          },
        ]}
      >

        {/* BACKDROP */}

        {menuOpen && (
          <Pressable
            style={styles.backdrop}
            onPress={() => closeMenu()}
          />
        )}

        {/* THREE ANIMATED ACTIONS */}

        {menuActions.map((item, index) =>
          renderMenuIcon(item, index)
        )}

        {/* CENTRAL BUTTON */}

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={toggleMenu}
          style={styles.fab}
          accessibilityRole="button"
          accessibilityLabel="Ouvrir le menu Présence"
          accessibilityState={{ expanded: menuOpen }}
        >
          <Animated.View
            style={{
              transform: [{ rotate }],
            }}
          >
            <Ionicons
              name="finger-print"
              size={33}
              color={themeStyles.fabIcon}
            />
          </Animated.View>
        </TouchableOpacity>

        {/* LABEL UNDER THE ICON */}

        <View
          pointerEvents="none"
          style={styles.labelContainer}
        >
          <Text style={styles.fabLabel}>
            PRÉSENCE
          </Text>
        </View>

      </View>

    </View>
  );
}

// ==========================================
// DYNAMIC STYLES
// ==========================================

function createStyles(C: {
  background: string;
  card: string;
  border: string;
  active: string;
  inactive: string;
  label: string;
  fabBorder: string;
  fabIcon: string;
  menuBackground: string;
  menuText: string;
  shadow: string;
}) {
  return StyleSheet.create({

    root: {
      flex: 1,
      minHeight: 0,
      backgroundColor: C.background,
    },

    // TAB BAR

    tabBar: {
      backgroundColor: C.card,
      borderTopWidth: 1,
      borderTopColor: C.border,
      paddingTop: 8,
      elevation: 0,
      zIndex: 1,
    },

    tabLabel: {
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
      marginBottom: 2,
    },

    tabIcon: {
      marginTop: 2,
    },

    // FAB CONTAINER

    fabWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'flex-end',
      zIndex: 9999,
      elevation: 20,
    },

    // BACKDROP

    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'transparent',
    },

    // CENTRAL BUTTON

    fab: {
      position: 'absolute',
      bottom: 58,
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: C.card,
      alignItems: 'center',
      justifyContent: 'center',

      shadowColor: C.shadow,
      shadowOpacity: 0.25,
      shadowOffset: {
        width: 0,
        height: 6,
      },
      shadowRadius: 12,

      elevation: 12,

      borderWidth: 1,
      borderColor: C.fabBorder,

      zIndex: 10000,
    },

    // MENU ACTION POSITION

    menuItemPosition: {
      position: 'absolute',
      left: '50%',
      marginLeft: -38,
      bottom: 88,
      width: 76,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10002,
      elevation: 22,
    },

    menuAction: {
      width: 76,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // ICON CIRCLE

    menuIconCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: C.menuBackground,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',

      shadowColor: C.shadow,
      shadowOpacity: 0.18,
      shadowOffset: {
        width: 0,
        height: 4,
      },
      shadowRadius: 8,

      elevation: 8,
    },

    // MENU LABEL

    menuLabelContainer: {
      marginTop: 6,
      paddingHorizontal: 7,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: C.menuBackground,
    },

    menuLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: C.menuText,
      textAlign: 'center',
    },

    // PRESENCE LABEL

    labelContainer: {
      position: 'absolute',
      bottom: 17,
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10001,
      elevation: 25,
    },

    fabLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: C.label,
      textAlign: 'center',
      includeFontPadding: false,
    },

  });
}
