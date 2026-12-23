
/**
 * LIFE'S ART STAFF
 * ATTENDANCE SCREEN
 * File: app/(tabs)/attendance/index.tsx
 *
 * ThemeContext — Light / Dark Mode
 *
 * Scroll:
 * - Native ScrollView (react-native)
 * - Vertical scrolling
 * - Bottom space for floating tab bar
 *
 * NOTE:
 * - Ny GestureHandlerRootView dia tokony ho eo amin'ny root
 *   (app/_layout.tsx) ihany, fa tsy ato amin'ity screen ity.
 *   Raha misy nested GestureHandlerRootView dia manimba ny scroll.
 */

import React, { useMemo } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { useRouter } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../../../contexts/ThemeContext';

// ==========================================
// TYPES
// ==========================================

type ScreenColors = {
  bg: string;
  card: string;
  primary: string;
  primaryDark: string;
  text: string;
  sub: string;
  border: string;
  green: string;
  surface: string;
};

// ==========================================
// STYLES
// ==========================================

const createStyles = (C: ScreenColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.bg,
    },

    safe: {
      flex: 1,
      backgroundColor: C.bg,
    },

    scroll: {
      flexGrow: 1,
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 180,
    },

    // HEADER

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 20,
    },

    title: {
      fontSize: 24.5,
      fontWeight: '900',
      color: C.text,
    },

    subtitle: {
      fontSize: 13.5,
      color: C.sub,
      marginTop: 3,
    },

    headerIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // ACTION CARD

    actionCard: {
      backgroundColor: C.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: C.border,
      padding: 20,
      marginBottom: 16,
    },

    actionPressed: {
      opacity: 0.82,
      transform: [{ scale: 0.99 }],
    },

    actionTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 18,
    },

    actionIconBox: {
      width: 64,
      height: 64,
      borderRadius: 18,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },

    actionBadge: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: C.surface,
    },

    actionBadgeText: {
      fontSize: 11.5,
      fontWeight: '900',
      letterSpacing: 0.8,
      color: C.primaryDark,
    },

    actionTitle: {
      fontSize: 21.5,
      fontWeight: '900',
      color: C.text,
      marginBottom: 10,
    },

    actionDescription: {
      fontSize: 14,
      lineHeight: 20,
      color: C.sub,
      marginBottom: 20,
    },

    actionDivider: {
      height: 1,
      backgroundColor: C.border,
      marginBottom: 14,
    },

    actionBottom: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },

    actionFooterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      flex: 1,
    },

    actionFooterDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: C.green,
    },

    actionFooterText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: C.sub,
    },

    actionArrow: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // SECURITY

    securityCard: {
      flexDirection: 'row',
      backgroundColor: C.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: C.border,
      padding: 18,
      gap: 14,
      marginTop: 4,
      marginBottom: 20,
    },

    securityBar: {
      width: 4,
      borderRadius: 3,
      backgroundColor: C.primary,
    },

    securityContent: {
      flex: 1,
    },

    securityTitle: {
      fontSize: 14.5,
      fontWeight: '900',
      color: C.text,
      marginBottom: 8,
    },

    securityText: {
      fontSize: 13,
      lineHeight: 19,
      color: C.sub,
    },

    // FOOTER

    footerDivider: {
      width: 44,
      height: 3,
      borderRadius: 3,
      backgroundColor: C.primary,
      alignSelf: 'center',
      marginBottom: 10,
      marginTop: 4,
    },

    footer: {
      textAlign: 'center',
      fontSize: 11.5,
      fontWeight: '600',
      color: C.sub,
    },
  });

// ==========================================
// ACTION CARD
// ==========================================

function ActionCard({
  title,
  description,
  badge,
  footer,
  icon,
  onPress,
  styles,
  primaryDark,
}: {
  title: string;
  description: string;
  badge: string;
  footer: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
  primaryDark: string;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={styles.actionCard}
      onPress={onPress}
    >
      <View style={styles.actionTop}>
        <View style={styles.actionIconBox}>
          <Ionicons
            name={icon}
            size={29}
            color={primaryDark}
          />
        </View>

        <View style={styles.actionBadge}>
          <Text style={styles.actionBadgeText}>
            {badge}
          </Text>
        </View>
      </View>

      <Text style={styles.actionTitle}>
        {title}
      </Text>

      <Text style={styles.actionDescription}>
        {description}
      </Text>

      <View style={styles.actionDivider} />

      <View style={styles.actionBottom}>
        <View style={styles.actionFooterRow}>
          <View style={styles.actionFooterDot} />

          <Text style={styles.actionFooterText}>
            {footer}
          </Text>
        </View>

        <View style={styles.actionArrow}>
          <Ionicons
            name="arrow-forward"
            size={20}
            color="#171717"
          />
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ==========================================
// MAIN SCREEN
// ==========================================

export default function AttendanceScreen() {
  const router = useRouter();

  const { isDark, colors } = useTheme();

  // ========================================
  // DYNAMIC THEME
  // ========================================

  const C = useMemo<ScreenColors>(
    () => ({
      bg: isDark
        ? '#000000'
        : colors.background,

      card: isDark
        ? '#111111'
        : colors.card,

      primary: colors.primary,

      primaryDark: isDark
        ? '#F4C542'
        : '#D9A900',

      text: isDark
        ? '#FFFFFF'
        : colors.text,

      sub: isDark
        ? '#B3B3B3'
        : colors.secondary,

      border: isDark
        ? '#292929'
        : colors.border,

      green: isDark
        ? '#45D49A'
        : '#16A36A',

      surface: isDark
        ? '#1A1A1A'
        : '#F0F1F4',
    }),
    [isDark, colors],
  );

  const s = useMemo(
    () => createStyles(C),
    [C],
  );

  // ========================================
  // UI
  // ========================================

  return (
    <SafeAreaView
      style={s.safe}
      edges={['top']}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.bg}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={true}
        keyboardShouldPersistTaps="handled"
      >
        {/* HEADER */}

        <View style={s.header}>
          <View>
            <Text style={s.title}>
              Pointage
            </Text>

            <Text style={s.subtitle}>
              Enregistrer une présence
            </Text>
          </View>

          <View style={s.headerIcon}>
            <Ionicons
              name="fingerprint"
              size={25}
              color={C.primaryDark}
            />
          </View>
        </View>

        {/* FACIAL RECOGNITION */}

        <ActionCard
          title="Reconnaissance faciale"
          description="Identifiez automatiquement un employé grâce à son visage enregistré."
          badge="BIOMÉTRIE"
          footer="Identification personnelle"
          icon="scan-outline"
          styles={s}
          primaryDark={C.primaryDark}
          onPress={() =>
            router.push('/attendance/facial')
          }
        />

        {/* QR CODE */}

        <ActionCard
          title="QR Code"
          description="Scannez le code QR personnel de l'employé pour enregistrer sa présence."
          badge="SCAN RAPIDE"
          footer="Pointage rapide"
          icon="qr-code-outline"
          styles={s}
          primaryDark={C.primaryDark}
          onPress={() =>
            router.push('/attendance/qrcode')
          }
        />

        {/* FINGERPRINT */}

        <ActionCard
          title="Empreinte digitale"
          description="Utilisez le capteur d'empreinte intégré au téléphone pour confirmer une présence."
          badge="BIOMÉTRIE"
          footer="Authentification téléphone"
          icon="finger-print"
          styles={s}
          primaryDark={C.primaryDark}
          onPress={() =>
            router.push('/attendance/fingerprint')
          }
        />

        {/* SECURITY */}

        <View style={s.securityCard}>
          <View style={s.securityBar} />

          <View style={s.securityContent}>
            <Text style={s.securityTitle}>
              Sécurité des données
            </Text>

            <Text style={s.securityText}>
              Les données de présence sont enregistrées
              localement sur cet appareil. La vérification
              biométrique est effectuée par Android.
            </Text>
          </View>
        </View>

        {/* FOOTER */}

        <View style={s.footerDivider} />

        <Text style={s.footer}>
          Life's Art · Gestion du personnel
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
