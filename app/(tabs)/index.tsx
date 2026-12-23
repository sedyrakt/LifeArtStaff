/**
 * LIFE'S ART STAFF
 * DASHBOARD SCREEN
 *
 * File: app/(tabs)/index.tsx
 *
 * ThemeContext — Light / Dark
 * Dark background: #000000
 *
 * Attendance:
 * - QR Code
 * - Facial Recognition
 * - Period Date Range Filter Modal (Calendar only)
 * - Real SQLite stats (no simulation)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  RefreshControl,
  Modal,
  Animated,
  Dimensions,
  Pressable,
  TouchableWithoutFeedback,
  Easing,
  Platform,
  BackHandler,
} from 'react-native';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter, type Href } from 'expo-router';

import {
  Ionicons,
  Feather,
  MaterialCommunityIcons,
} from '@expo/vector-icons';

import { useTheme } from '../../contexts/ThemeContext';

import { getActiveEmployees } from '../../database/employees';
import {
  getAttendanceHistory,
  type AttendanceWithEmployee,
} from '../../database/attendance';

// ==========================================
// TYPES
// ==========================================

type DashboardColors = {
  bg: string;
  card: string;
  primary: string;
  primarySoft: string;
  text: string;
  sub: string;
  border: string;
  green: string;
  greenSoft: string;
  red: string;
  redSoft: string;
  surface: string;
};

type DashboardStats = {
  employees: number;
  presents: number;
  retards: number;
  absents: number;
  taux: number;
};

type SidebarMenuItem = {
  key: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  darkColor: string;
  route?: Href;
};

type DateFilter = {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
};

// ==========================================
// DATE & CONSTANTS
// ==========================================

const JOURS = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];

const MOIS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const WEEK_DAYS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

const SCREEN_WIDTH = Dimensions.get('window').width;
const SIDEBAR_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 320);

const SIDEBAR_ITEMS: SidebarMenuItem[] = [
  {
    key: 'home',
    title: 'Accueil',
    description: 'Tableau de bord général',
    icon: 'home-outline',
    color: '#FFF2CC',
    darkColor: '#3A321C',
  },
  {
    key: 'employees',
    title: 'Employees',
    description: 'Liste et gestion du personnel',
    icon: 'people-outline',
    color: '#E8F0FF',
    darkColor: '#17243D',
    route: '/(tabs)/employees' as Href,
  },
  {
    key: 'leaves',
    title: 'Gestion de conge',
    description: 'Demandes et suivi des congés',
    icon: 'calendar-outline',
    color: '#E5F5EB',
    darkColor: '#183025',
    route: '/leaves' as Href,
  },
  {
    key: 'absent',
    title: 'Marquer absent',
    description: 'Enregistrer une absence journalière',
    icon: 'person-remove-outline',
    color: '#FEE4E2',
    darkColor: '#3A1717',
    route: '/attendance/absent' as Href,
  },
  {
    key: 'holiday',
    title: 'Marque ferie',
    description: 'Déclarer un jour férié',
    icon: 'sparkles-outline',
    color: '#FFF0E3',
    darkColor: '#382619',
    route: '/holidays' as Href,
  },
  {
    key: 'history',
    title: 'Historique',
    description: 'Journal des présences et pointages',
    icon: 'time-outline',
    color: '#EDE7F6',
    darkColor: '#302641',
    route: '/(tabs)/history' as Href,
  },
  {
    key: 'settings',
    title: 'Parametres',
    description: 'Thème, sécurité et configuration',
    icon: 'settings-outline',
    color: '#E1F7F4',
    darkColor: '#15312E',
    route: '/(tabs)/settings' as Href,
  },
];

function toIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

// ==========================================
// STYLES — GOOGLE MATERIAL 3 INSPIRED
// ==========================================

const createStyles = (C: DashboardColors, isDark: boolean) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: C.bg,
    },

    scroll: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 124,
    },

    // HEADER
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 18,
      paddingHorizontal: 2,
    },

    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },

    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },

    logoBox: {
      width: 54,
      height: 54,
      borderRadius: 27,
      borderWidth: 1.5,
      borderColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#FFFFFF',
      padding: 5,
      overflow: 'hidden',
    },

    logo: {
      width: '100%',
      height: '100%',
      borderRadius: 27,
    },

    hello: {
      color: C.sub,
      fontSize: 12.5,
      fontWeight: '500',
    },

    brand: {
      color: C.text,
      fontSize: 19,
      fontWeight: '700',
      letterSpacing: -0.3,
    },

    date: {
      color: C.sub,
      fontSize: 12,
      marginTop: 1,
      fontWeight: '500',
    },

    calendarBtn: {
      width: 49,
      height: 49,
      borderRadius: 15,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarBtnActive: {
      backgroundColor: isDark ? '#2B240E' : '#FEF6DC',
      borderColor: C.primary,
    },

    filterDot: {
      position: 'absolute',
      top: 9,
      right: 9,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: C.primary,
    },

    menuBtn: {
      width: 49,
      height: 49,
      borderRadius: 15,
      backgroundColor: isDark ? '#302812' : '#FFF0B9',
      borderWidth: 1,
      borderColor: isDark ? '#67521A' : '#F2D978',
      alignItems: 'center',
      justifyContent: 'center',
    },

    // HERO
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 22,
      borderRadius: 28,
      marginBottom: 22,
      backgroundColor: C.primary,
      overflow: 'hidden',
    },

    heroGlow: {
      position: 'absolute',
      top: -64,
      right: -42,
      width: 220,
      height: 220,
      borderRadius: 110,
      backgroundColor: 'rgba(255,255,255,0.2)',
    },

    heroContent: {
      flex: 1,
      paddingRight: 12,
    },

    heroTagPill: {
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(0,0,0,0.10)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      marginBottom: 10,
    },

    heroTag: {
      fontSize: 10.5,
      fontWeight: '700',
      color: '#1A1A1A',
      letterSpacing: 0.9,
    },

    heroTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: '#1A1A1A',
      lineHeight: 28,
      letterSpacing: -0.3,
      marginBottom: 6,
    },

    heroSub: {
      fontSize: 13,
      color: '#1A1A1A',
      opacity: 0.82,
      lineHeight: 18,
      fontWeight: '500',
    },

    heroIcon: {
      width: 68,
      height: 68,
      borderRadius: 24,
      backgroundColor: 'rgba(0,0,0,0.10)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    // SECTIONS
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
      marginTop: 6,
      paddingHorizontal: 2,
    },

    sectionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },

    bar: {
      width: 4,
      height: 18,
      backgroundColor: C.primary,
      borderRadius: 999,
    },

    sectionTitle: {
      fontSize: 16.5,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.2,
    },

    sectionRight: {
      fontSize: 12.5,
      color: C.sub,
      fontWeight: '600',
    },

    periodChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: C.primarySoft,
      borderWidth: 1,
      borderColor: C.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },

    periodChipText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: C.text,
    },

    // STATISTICS
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginBottom: 10,
    },

    card: {
      width: '48.6%',
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 16,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    iconBox: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },

    cardValue: {
      fontSize: 28,
      fontWeight: '700',
      color: C.text,
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.5,
    },

    cardTitle: {
      fontSize: 14.5,
      fontWeight: '600',
      color: C.text,
      marginTop: 2,
    },

    cardSub: {
      fontSize: 12,
      color: C.sub,
      marginTop: 2,
      fontWeight: '500',
    },

    // ACTIONS
    actionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 16,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    actionCardOutlined: {
      borderColor: C.primary,
    },

    actionIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },

    actionTextContainer: {
      flex: 1,
      marginLeft: 14,
    },

    actionTitle: {
      fontSize: 15.5,
      fontWeight: '600',
      color: C.text,
    },

    actionSub: {
      fontSize: 12.5,
      color: C.sub,
      marginTop: 2,
      fontWeight: '500',
    },

    // EMPTY ACTIVITIES
    emptyCard: {
      backgroundColor: C.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      paddingVertical: 34,
      paddingHorizontal: 20,
      marginBottom: 22,
    },

    emptyIcon: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },

    emptyTitle: {
      fontSize: 15.5,
      fontWeight: '700',
      color: C.text,
    },

    emptySub: {
      fontSize: 13,
      color: C.sub,
      marginTop: 4,
      textAlign: 'center',
    },

    // ACTIVITY ROW
    activityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 18,
      padding: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
      gap: 12,
    },

    activityName: {
      fontWeight: '600',
      fontSize: 14.5,
      color: C.text,
    },

    activityTime: {
      color: C.sub,
      fontSize: 12,
      marginTop: 2,
    },

    // FOOTER
    footer: {
      alignItems: 'center',
      marginTop: 8,
    },

    footerDot: {
      width: 36,
      height: 4,
      borderRadius: 999,
      backgroundColor: C.primary,
      marginBottom: 10,
    },

    footerText: {
      fontSize: 12,
      color: C.sub,
      fontWeight: '500',
    },

    // CALENDAR FILTER MODAL (CALENDAR ONLY)
    calOverlay: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(0,0,0,0.78)' : 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 16,
    },

    calCard: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: C.card,
      borderRadius: 24,
      padding: 18,
      borderWidth: 1,
      borderColor: C.border,
    },

    calHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 14,
    },

    calEyebrow: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.1,
      color: C.primary,
      marginBottom: 4,
    },

    calTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: C.text,
    },

    calClose: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    presetRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
      marginBottom: 14,
    },

    presetChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },

    presetText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: C.text,
    },

    monthNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },

    monthArrow: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    monthTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: C.text,
    },

    weekRow: {
      flexDirection: 'row',
      marginBottom: 4,
    },

    weekCell: {
      width: '14.2857%',
      alignItems: 'center',
      paddingVertical: 5,
    },

    weekText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: C.sub,
    },

    daysGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },

    dayCell: {
      width: '14.2857%',
      aspectRatio: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
    },

    dayInRange: {
      backgroundColor: C.primarySoft,
      borderRadius: 0,
    },

    dayEndpoint: {
      backgroundColor: C.primary,
      borderRadius: 10,
    },

    dayToday: {
      borderWidth: 1.5,
      borderColor: C.primary,
    },

    dayText: {
      fontSize: 13,
      fontWeight: '600',
      color: C.text,
    },

    dayEndpointText: {
      color: '#171717',
      fontWeight: '900',
    },

    calFooter: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
    },

    calResetBtn: {
      flex: 1,
      height: 46,
      borderRadius: 13,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calResetText: {
      fontSize: 13,
      fontWeight: '800',
      color: C.text,
    },

    calApplyBtn: {
      flex: 1.3,
      height: 46,
      borderRadius: 13,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calApplyText: {
      fontSize: 13,
      fontWeight: '900',
      color: '#171717',
    },

    // SIDEBAR (LEFT DRAWER)
    sidebarOverlay: {
      flex: 1,
      flexDirection: 'row',
    },

    sidebarBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(0,0,0,0.45)',
    },

    sidebarPanel: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      width: SIDEBAR_WIDTH,
      backgroundColor: C.bg,
      borderTopRightRadius: 24,
      borderBottomRightRadius: 24,
      borderRightWidth: 1,
      borderColor: C.border,
      paddingTop: Platform.OS === 'ios' ? 55 : 35,
      shadowColor: '#000',
      shadowOffset: { width: 4, height: 0 },
      shadowOpacity: isDark ? 0.5 : 0.15,
      shadowRadius: 12,
      elevation: 18,
    },

    sidebarHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: 20,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },

    sidebarEyebrow: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.3,
      color: C.primary,
      marginBottom: 6,
    },

    sidebarTitle: {
      fontSize: 24,
      fontWeight: '900',
      color: C.text,
    },

    sidebarSubtitle: {
      fontSize: 12,
      color: C.sub,
      marginTop: 4,
    },

    sidebarClose: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    sidebarContent: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 30,
    },

    sidebarItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 12,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    sidebarItemActive: {
      borderColor: C.primary,
    },

    sidebarItemIcon: {
      width: 42,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },

    sidebarItemText: {
      flex: 1,
      marginRight: 8,
    },

    sidebarItemTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: C.text,
    },

    sidebarItemDescription: {
      fontSize: 11,
      color: C.sub,
      marginTop: 3,
      lineHeight: 15,
    },

    sidebarInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: isDark ? '#14291D' : '#EAF5ED',
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderRadius: 11,
      marginTop: 6,
      borderWidth: isDark ? 1 : 0,
      borderColor: isDark ? '#28543A' : 'transparent',
    },

    sidebarInfoText: {
      color: C.green,
      fontSize: 11,
      fontWeight: '700',
    },
  });

// ==========================================
// STAT CARD
// ==========================================

function StatCard({
  icon,
  iconBg,
  value,
  title,
  sub,
  styles,
}: {
  icon: React.ReactNode;
  iconBg: string;
  value: number;
  title: string;
  sub: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.card}>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        {icon}
      </View>

      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSub}>{sub}</Text>
    </View>
  );
}

// ==========================================
// ACTION CARD
// ==========================================

function ActionCard({
  icon,
  title,
  subtitle,
  onPress,
  outlined,
  styles,
  primary,
  subColor,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
  outlined?: boolean;
  styles: ReturnType<typeof createStyles>;
  primary: string;
  subColor: string;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={[styles.actionCard, outlined && styles.actionCardOutlined]}
    >
      <View style={styles.actionIcon}>{icon}</View>

      <View style={styles.actionTextContainer}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSub}>{subtitle}</Text>
      </View>

      <Feather
        name="chevron-right"
        size={20}
        color={outlined ? primary : subColor}
      />
    </TouchableOpacity>
  );
}

// ==========================================
// DASHBOARD
// ==========================================

export default function Dashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useTheme();

  const C = useMemo<DashboardColors>(
    () => ({
      bg: isDark ? '#000000' : '#F6F7F9',
      card: isDark ? '#111111' : '#FFFFFF',
      primary: colors.primary,
      primarySoft: isDark ? '#332B13' : '#FEF6DC',
      text: isDark ? '#FFFFFF' : '#101828',
      sub: isDark ? '#B3B3B3' : '#667085',
      border: isDark ? '#292929' : '#EAECF0',
      green: isDark ? '#45D49A' : '#12B76A',
      greenSoft: isDark ? '#123B2B' : '#D1FADF',
      red: isDark ? '#FF7378' : '#F04438',
      redSoft: isDark ? '#3A1717' : '#FEE4E2',
      surface: isDark ? '#1A1A1A' : '#F9FAFB',
    }),
    [isDark, colors],
  );

  const s = useMemo(() => createStyles(C, isDark), [C, isDark]);

  // ==========================================
  // PERIOD FILTER STATE (CALENDAR ONLY)
  // ==========================================

  const todayIso = toIsoDate();
  const [dateFilter, setDateFilter] = useState<DateFilter>({
    startDate: todayIso,
    endDate: todayIso,
  });

  const isFiltered =
    dateFilter.startDate !== todayIso || dateFilter.endDate !== todayIso;

  const periodLabel = useMemo(() => {
    if (dateFilter.startDate === todayIso && dateFilter.endDate === todayIso) {
      return "Aujourd'hui";
    }
    if (dateFilter.startDate === dateFilter.endDate) {
      return formatDisplayDate(dateFilter.startDate);
    }
    return `${formatDisplayDate(dateFilter.startDate)} → ${formatDisplayDate(dateFilter.endDate)}`;
  }, [dateFilter, todayIso]);

  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [draftStart, setDraftStart] = useState(todayIso);
  const [draftEnd, setDraftEnd] = useState(todayIso);
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [calYear, setCalYear] = useState(new Date().getFullYear());

  const openCalendarFilter = useCallback(() => {
    setDraftStart(dateFilter.startDate);
    setDraftEnd(dateFilter.endDate);
    const refDate = new Date(`${dateFilter.startDate}T00:00:00`);
    setCalMonth(refDate.getMonth());
    setCalYear(refDate.getFullYear());
    setCalendarModalVisible(true);
  }, [dateFilter]);

  const calendarDays = useMemo(() => {
    const offset = (new Date(calYear, calMonth, 1).getDay() + 6) % 7;
    const count = new Date(calYear, calMonth + 1, 0).getDate();
    const arr: (number | null)[] = [];
    for (let i = 0; i < offset; i++) arr.push(null);
    for (let d = 1; d <= count; d++) arr.push(d);
    return arr;
  }, [calMonth, calYear]);

  const handleSelectCalendarDay = (day: number) => {
    const picked = toIsoDate(new Date(calYear, calMonth, day));
    if (draftStart !== draftEnd) {
      setDraftStart(picked);
      setDraftEnd(picked);
      return;
    }
    if (picked < draftStart) {
      setDraftStart(picked);
    } else {
      setDraftEnd(picked);
    }
  };

  const applyPresetRange = (preset: 'today' | '7d' | 'month') => {
    const now = new Date();
    const end = toIsoDate(now);
    if (preset === 'today') {
      setDraftStart(end);
      setDraftEnd(end);
      return;
    }
    if (preset === '7d') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setDraftStart(toIsoDate(start));
      setDraftEnd(end);
      return;
    }
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    setDraftStart(toIsoDate(firstOfMonth));
    setDraftEnd(end);
  };

  const applyDateFilter = () => {
    const start = draftStart <= draftEnd ? draftStart : draftEnd;
    const end = draftEnd >= draftStart ? draftEnd : draftStart;
    setDateFilter({ startDate: start, endDate: end });
    setCalendarModalVisible(false);
  };

  const resetDateFilter = () => {
    const nowIso = toIsoDate();
    setDraftStart(nowIso);
    setDraftEnd(nowIso);
    setDateFilter({ startDate: nowIso, endDate: nowIso });
    setCalendarModalVisible(false);
  };

  // ==========================================
  // SIDEBAR STATE (LEFT DRAWER)
  // ==========================================

  const [sidebarVisible, setSidebarVisible] = useState(false);

  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const openSidebar = useCallback(() => {
    setSidebarVisible(true);

    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [slideAnim, fadeAnim]);

  const closeSidebar = useCallback(
    (afterClose?: () => void) => {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -SIDEBAR_WIDTH,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setSidebarVisible(false);
          afterClose?.();
        }
      });
    },
    [slideAnim, fadeAnim],
  );

  useEffect(() => {
    if (!sidebarVisible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSidebar();
      return true;
    });
    return () => sub.remove();
  }, [sidebarVisible, closeSidebar]);

  const navigateFromSidebar = useCallback(
    (item: SidebarMenuItem) => {
      closeSidebar(() => {
        if (item.route) {
          router.push(item.route);
        }
      });
    },
    [closeSidebar, router],
  );

  const today = new Date();
  const dateStr =
    `${JOURS[today.getDay()]} ` +
    `${today.getDate()} ` +
    `${MOIS[today.getMonth()]} ` +
    `${today.getFullYear()}`;

  const [stats, setStats] = useState<DashboardStats>({
    employees: 0,
    presents: 0,
    retards: 0,
    absents: 0,
    taux: 0,
  });

  const [activities, setActivities] = useState<AttendanceWithEmployee[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // ==========================================
  // LOAD REAL DATA FROM SQLITE (NO SIMULATION)
  // ==========================================

  const loadDashboardData = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);

        const [activeEmployees, allHistory] = await Promise.all([
          getActiveEmployees(),
          getAttendanceHistory(),
        ]);

        const filteredRecords = allHistory.filter(
          (r) =>
            r.attendance_date >= dateFilter.startDate &&
            r.attendance_date <= dateFilter.endDate,
        );

        const totalEmployees = activeEmployees.length;

        const presentCount = filteredRecords.filter(
          (r) => r.status === 'present' || r.status === 'late',
        ).length;

        const lateCount = filteredRecords.filter(
          (r) => r.status === 'late',
        ).length;

        const absentCount = filteredRecords.filter(
          (r) => r.status === 'absent',
        ).length;

        const isSingleDay = dateFilter.startDate === dateFilter.endDate;
        const denominator = isSingleDay
          ? totalEmployees
          : filteredRecords.length;

        const taux =
          denominator > 0
            ? Math.min(100, Math.round((presentCount / denominator) * 100))
            : 0;

        setStats({
          employees: totalEmployees,
          presents: presentCount,
          retards: lateCount,
          absents: absentCount,
          taux,
        });

        setActivities(filteredRecords.slice(0, 5));
      } catch (error) {
        console.error('[DASHBOARD] LOAD ERROR:', error);
      } finally {
        if (isRefresh) setRefreshing(false);
      }
    },
    [dateFilter.startDate, dateFilter.endDate],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboardData(false);
    }, [loadDashboardData]),
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.bg}
      />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboardData(true)}
            tintColor={C.primary}
          />
        }
      >
        {/* HEADER */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <View style={s.logoBox}>
              <Image
                source={require('../../assets/logo.png')}
                style={s.logo}
                resizeMode="contain"
              />
            </View>

            <View>
              <Text style={s.hello}>Bonjour,</Text>
              <Text style={s.brand}>LIFE&apos;S ART</Text>
              <Text style={s.date}>{dateStr}</Text>
            </View>
          </View>

          <View style={s.headerRight}>
            <Pressable
              onPress={openCalendarFilter}
              style={({ pressed }) => [
                s.calendarBtn,
                isFiltered && s.calendarBtnActive,
                pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Filtrer par période"
            >
              <Ionicons
                name="calendar-outline"
                size={22}
                color={isFiltered ? C.primary : C.text}
              />
              {isFiltered && <View style={s.filterDot} />}
            </Pressable>

            <Pressable
              onPress={openSidebar}
              style={({ pressed }) => [
                s.menuBtn,
                pressed && {
                  opacity: 0.65,
                  transform: [{ scale: 0.96 }],
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir le menu latéral"
            >
              <Ionicons
                name="menu"
                size={25}
                color={isDark ? '#F4C542' : '#765700'}
              />
            </Pressable>
          </View>
        </View>

        {/* HERO */}
        <View style={s.hero}>
          <View style={s.heroGlow} />

          <View style={s.heroContent}>
            <View style={s.heroTagPill}>
              <Text style={s.heroTag}>ESPACE PROFESSIONNEL</Text>
            </View>

            <Text style={s.heroTitle}>
              {'Gérez votre équipe\nen toute simplicité.'}
            </Text>

            <Text style={s.heroSub}>
              Suivez les présences et les activités de vos employés.
            </Text>
          </View>

          <View style={s.heroIcon}>
            <Ionicons name="people-outline" size={34} color="#1A1A1A" />
          </View>
        </View>

        {/* VUE D'ENSEMBLE */}
        <View style={s.sectionRow}>
          <View style={s.sectionLeft}>
            <View style={s.bar} />
            <Text style={s.sectionTitle}>Vue d&apos;ensemble</Text>
          </View>

          <Pressable
            onPress={openCalendarFilter}
            style={isFiltered ? s.periodChip : undefined}
          >
            {isFiltered && (
              <Ionicons name="calendar" size={12} color={C.primary} />
            )}
            <Text
              style={isFiltered ? s.periodChipText : s.sectionRight}
              numberOfLines={1}
            >
              {periodLabel}
            </Text>
          </Pressable>
        </View>

        {/* STATISTICS */}
        <View style={s.grid}>
          <StatCard
            styles={s}
            icon={<Ionicons name="people" size={20} color={C.primary} />}
            iconBg={C.primarySoft}
            value={stats.employees}
            title="Employés"
            sub="Effectif actif"
          />

          <StatCard
            styles={s}
            icon={<Feather name="check-circle" size={20} color={C.green} />}
            iconBg={C.greenSoft}
            value={stats.presents}
            title="Présents"
            sub={`${stats.taux}% présence`}
          />

          <StatCard
            styles={s}
            icon={<Feather name="clock" size={20} color={C.red} />}
            iconBg={C.redSoft}
            value={stats.retards}
            title="En retard"
            sub="Arrivées tardives"
          />

          <StatCard
            styles={s}
            icon={<Feather name="x-circle" size={20} color={C.red} />}
            iconBg={C.redSoft}
            value={stats.absents}
            title="Absents"
            sub={isFiltered ? 'Sur la période' : 'Enregistrés'}
          />
        </View>

        {/* ENREGISTRER UNE PRÉSENCE */}
        <View style={s.sectionRow}>
          <View style={s.sectionLeft}>
            <View style={s.bar} />
            <Text style={s.sectionTitle}>Enregistrer une présence</Text>
          </View>
        </View>

        {/* QR CODE */}
        <ActionCard
          styles={s}
          primary={C.primary}
          subColor={C.sub}
          icon={
            <MaterialCommunityIcons
              name="qrcode-scan"
              size={24}
              color={C.primary}
            />
          }
          title="Scanner QR Code"
          subtitle="Scanner le code personnel"
          onPress={() => router.push('/attendance/qrcode')}
        />

        {/* FACIAL RECOGNITION */}
        <ActionCard
          styles={s}
          primary={C.primary}
          subColor={C.sub}
          icon={
            <MaterialCommunityIcons
              name="face-recognition"
              size={24}
              color={C.primary}
            />
          }
          title="Reconnaissance faciale"
          subtitle="Identifier par le visage"
          outlined
          onPress={() => router.push('/attendance/facial')}
        />

        {/* ACTIVITÉS RÉCENTES */}
        <View style={s.sectionRow}>
          <View style={s.sectionLeft}>
            <View style={s.bar} />
            <Text style={s.sectionTitle}>Activités récentes</Text>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/history')}
            activeOpacity={0.7}
          >
            <Text style={[s.sectionRight, { color: C.primary, fontWeight: '700' }]}>
              Voir tout
            </Text>
          </TouchableOpacity>
        </View>

        {/* ACTIVITIES */}
        {activities.length === 0 ? (
          <View style={s.emptyCard}>
            <View style={s.emptyIcon}>
              <Feather name="clock" size={24} color={C.primary} />
            </View>

            <Text style={s.emptyTitle}>Aucune présence</Text>
            <Text style={s.emptySub}>
              Aucun pointage sur la période sélectionnée.
            </Text>
          </View>
        ) : (
          activities.map((a) => {
            const fullName =
              `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim() || 'Employé';
            const timeLabel = a.check_out
              ? `${formatDisplayDate(a.attendance_date)} · Entrée ${a.check_in ?? '--:--'} · Sortie ${a.check_out}`
              : `${formatDisplayDate(a.attendance_date)} · Entrée ${a.check_in ?? '--:--'}`;

            return (
              <View key={a.id} style={s.activityRow}>
                <View style={s.emptyIcon}>
                  <Feather name="clock" size={20} color={C.primary} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={s.activityName}>{fullName}</Text>
                  <Text style={s.activityTime}>{timeLabel}</Text>
                </View>
              </View>
            );
          })
        )}

        {/* FOOTER */}
        <View style={s.footer}>
          <View style={s.footerDot} />
          <Text style={s.footerText}>Life&apos;s Art · Gestion du personnel</Text>
        </View>
      </ScrollView>

      {/* PERIOD CALENDAR MODAL (CALENDAR ONLY) */}
      <Modal
        visible={calendarModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setCalendarModalVisible(false)}
      >
        <View style={s.calOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCalendarModalVisible(false)}
          />

          <View style={s.calCard}>
            <View style={s.calHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.calEyebrow}>FILTRE PÉRIODE</Text>
                <Text style={s.calTitle}>Sélectionner une plage</Text>
              </View>

              <Pressable
                onPress={() => setCalendarModalVisible(false)}
                style={s.calClose}
              >
                <Ionicons name="close" size={20} color={C.text} />
              </Pressable>
            </View>

            <View style={s.presetRow}>
              <Pressable
                onPress={() => applyPresetRange('today')}
                style={s.presetChip}
              >
                <Text style={s.presetText}>Aujourd&apos;hui</Text>
              </Pressable>
              <Pressable
                onPress={() => applyPresetRange('7d')}
                style={s.presetChip}
              >
                <Text style={s.presetText}>7 derniers jours</Text>
              </Pressable>
              <Pressable
                onPress={() => applyPresetRange('month')}
                style={s.presetChip}
              >
                <Text style={s.presetText}>Ce mois</Text>
              </Pressable>
            </View>

            <View style={s.monthNav}>
              <Pressable
                onPress={() => {
                  const next = new Date(calYear, calMonth - 1, 1);
                  setCalMonth(next.getMonth());
                  setCalYear(next.getFullYear());
                }}
                style={s.monthArrow}
              >
                <Ionicons name="chevron-back" size={20} color={C.text} />
              </Pressable>

              <Text style={s.monthTitle}>
                {MOIS[calMonth]} {calYear}
              </Text>

              <Pressable
                onPress={() => {
                  const next = new Date(calYear, calMonth + 1, 1);
                  setCalMonth(next.getMonth());
                  setCalYear(next.getFullYear());
                }}
                style={s.monthArrow}
              >
                <Ionicons name="chevron-forward" size={20} color={C.text} />
              </Pressable>
            </View>

            <View style={s.weekRow}>
              {WEEK_DAYS.map((d) => (
                <View key={d} style={s.weekCell}>
                  <Text style={s.weekText}>{d}</Text>
                </View>
              ))}
            </View>

            <View style={s.daysGrid}>
              {calendarDays.map((day, idx) => {
                if (day === null) {
                  return <View key={`e-${idx}`} style={s.dayCell} />;
                }

                const iso = toIsoDate(new Date(calYear, calMonth, day));
                const isStart = iso === draftStart;
                const isEnd = iso === draftEnd;
                const isEndpoint = isStart || isEnd;
                const inRange = iso > draftStart && iso < draftEnd;
                const isToday = iso === todayIso;

                return (
                  <Pressable
                    key={iso}
                    onPress={() => handleSelectCalendarDay(day)}
                    style={[
                      s.dayCell,
                      inRange && s.dayInRange,
                      isEndpoint && s.dayEndpoint,
                      isToday && !isEndpoint && s.dayToday,
                    ]}
                  >
                    <Text
                      style={[
                        s.dayText,
                        isEndpoint && s.dayEndpointText,
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={s.calFooter}>
              <Pressable onPress={resetDateFilter} style={s.calResetBtn}>
                <Text style={s.calResetText}>Réinitialiser</Text>
              </Pressable>
              <Pressable onPress={applyDateFilter} style={s.calApplyBtn}>
                <Text style={s.calApplyText}>Appliquer</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* SIDEBAR DRAWER (LEFT) */}
      <Modal
        visible={sidebarVisible}
        transparent
        animationType="none"
        onRequestClose={() => closeSidebar()}
        statusBarTranslucent
      >
        <View style={s.sidebarOverlay}>
          <Animated.View style={[s.sidebarBackdrop, { opacity: fadeAnim }]}>
            <TouchableWithoutFeedback onPress={() => closeSidebar()}>
              <View style={{ flex: 1 }} />
            </TouchableWithoutFeedback>
          </Animated.View>

          <Animated.View
            style={[
              s.sidebarPanel,
              {
                paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 55 : 35),
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            <View style={s.sidebarHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.sidebarEyebrow}>NAVIGATION</Text>
                <Text style={s.sidebarTitle}>Menu</Text>
                <Text style={s.sidebarSubtitle}>Accédez à vos modules</Text>
              </View>

              <Pressable
                onPress={() => closeSidebar()}
                style={({ pressed }) => [
                  s.sidebarClose,
                  pressed && { opacity: 0.6 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Fermer le menu"
              >
                <Ionicons name="close" size={22} color={C.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={s.sidebarContent}
            >
              {SIDEBAR_ITEMS.map((item) => {
                const isHome = item.key === 'home';
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => navigateFromSidebar(item)}
                    style={({ pressed }) => [
                      s.sidebarItem,
                      isHome && s.sidebarItemActive,
                      pressed && {
                        opacity: 0.7,
                        transform: [{ scale: 0.985 }],
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ouvrir ${item.title}`}
                  >
                    <View
                      style={[
                        s.sidebarItemIcon,
                        {
                          backgroundColor: isDark ? item.darkColor : item.color,
                        },
                      ]}
                    >
                      <Ionicons name={item.icon} size={21} color={C.text} />
                    </View>

                    <View style={s.sidebarItemText}>
                      <Text style={s.sidebarItemTitle}>{item.title}</Text>
                      <Text style={s.sidebarItemDescription} numberOfLines={2}>
                        {item.description}
                      </Text>
                    </View>

                    <Ionicons name="chevron-forward" size={17} color={C.primary} />
                  </Pressable>
                );
              })}

              <View style={s.sidebarInfo}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={18}
                  color={C.green}
                />
                <Text style={s.sidebarInfoText}>
                  Données locales • Mode hors ligne
                </Text>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}