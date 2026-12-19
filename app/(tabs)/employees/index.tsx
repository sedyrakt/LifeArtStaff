/**
 * LIFE'S ART STAFF
 * EMPLOYEES SCREEN
 * File: app/(tabs)/employees/index.tsx
 *
 * - ThemeContext — Light / Dark Mode
 * - Dark background: #000000
 * - Offline SQLite employee management
 * - Safe Area / Android Edge-to-Edge compatible
 * - Calendar icon in search bar + Custom Calendar Modal (history.tsx style)
 * - Added date displayed on each employee card
 */

import React, {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Feather, Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';

import {
  getAllEmployees,
  type Employee,
} from '../../../database/employees';

import { useTheme } from '../../../contexts/ThemeContext';

// ==========================================
// TYPES
// ==========================================

type FilterType = 'all' | 'face' | 'qr';
type DateFilterMode = 'recent' | 'ancien';

type EmployeeColors = {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  background: string;
  card: string;
  surface: string;
  text: string;
  secondary: string;
  muted: string;
  border: string;
  graySoft: string;
  overlay: string;
  green: string;
  greenLight: string;
  red: string;
  redLight: string;
  blue: string;
  blueLight: string;
  avatarBackground: string;
  avatarText: string;
};

const WEEK_DAYS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

const MONTHS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

// ==========================================
// HELPERS
// ==========================================

const padNumber = (value: number) => String(value).padStart(2, '0');

const formatISODate = (date: Date) =>
  `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`;

const todayISO = () => formatISODate(new Date());

const formatDisplayDate = (value: string) => {
  if (!value) return '';
  const parts = value.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
};

const isValidISODate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(year, month, 0).getDate();
};

const parseISODate = (value: string): Date | null => {
  if (!isValidISODate(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

function getInitials(employee: Employee): string {
  const first = employee.first_name?.trim()?.charAt(0) ?? '';
  const last = employee.last_name?.trim()?.charAt(0) ?? '';
  return `${first}${last}`.toUpperCase() || 'EM';
}

function hasFacialTemplate(employee: Employee): boolean {
  return Boolean(
    employee.facial_template &&
      employee.facial_template.trim().length > 0,
  );
}

function hasQrCode(employee: Employee): boolean {
  const anyEmp = employee as Employee & { qr_code?: string | null };
  const qr = anyEmp.qr_code ?? employee.employee_code ?? '';
  return Boolean(qr && qr.trim().length > 0);
}

function getEmployeeDateISO(employee: Employee): string | null {
  const anyEmp = employee as Employee & {
    created_at?: string | null;
    createdAt?: string | null;
    hire_date?: string | null;
  };
  const raw = anyEmp.created_at ?? anyEmp.createdAt ?? anyEmp.hire_date;
  if (!raw) return null;

  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(String(raw).trim());
  if (isoMatch && isValidISODate(isoMatch[1])) {
    return isoMatch[1];
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatISODate(parsed);
}

// ==========================================
// STYLES — GOOGLE MATERIAL 3 INSPIRED
// ==========================================

const createStyles = (C: EmployeeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: C.background,
    },

    container: {
      flex: 1,
      paddingHorizontal: 16,
    },

    // HEADER
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
      paddingHorizontal: 2,
    },

    headerBrand: {
      fontSize: 11.5,
      fontWeight: '700',
      letterSpacing: 1,
      color: C.primaryDark,
      marginBottom: 3,
    },

    headerTitle: {
      fontSize: 28,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.4,
    },

    headerSubtitle: {
      fontSize: 13,
      color: C.secondary,
      marginTop: 2,
      fontWeight: '500',
    },

    addButton: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    buttonPressed: {
      opacity: 0.78,
      transform: [{ scale: 0.96 }],
    },

    // STATISTICS
    statsRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 14,
    },

    statCard: {
      flex: 1,
      minHeight: 88,
      backgroundColor: C.card,
      borderRadius: 20,
      padding: 14,
      borderWidth: 1,
      borderColor: C.border,
      justifyContent: 'space-between',
    },

    statValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },

    statDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },

    statValue: {
      fontSize: 22,
      fontWeight: '700',
      color: C.text,
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.3,
    },

    statLabel: {
      fontSize: 12,
      color: C.secondary,
      fontWeight: '600',
    },

    // SEARCH
    searchBox: {
      height: 50,
      backgroundColor: C.card,
      borderRadius: 25,
      borderWidth: 1,
      borderColor: C.border,
      paddingLeft: 16,
      paddingRight: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 12,
    },

    searchInput: {
      flex: 1,
      height: '100%',
      fontSize: 14.5,
      color: C.text,
      paddingVertical: 0,
    },

    searchCalendarButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.card,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 2,
    },

    searchCalendarButtonActive: {
      borderColor: C.primary,
      backgroundColor: C.primarySoft,
    },

    // FILTERS
    filtersRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 18,
      flexWrap: 'wrap',
    },

    filterChip: {
      paddingHorizontal: 14,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 6,
    },

    filterChipActive: {
      backgroundColor: C.primary,
      borderColor: C.primary,
    },

    filterChipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: C.secondary,
    },

    filterChipTextActive: {
      color: '#171717',
      fontWeight: '700',
    },

    // LIST HEADER
    listHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
      paddingHorizontal: 2,
    },

    listTitle: {
      fontSize: 16.5,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.2,
    },

    listCount: {
      fontSize: 12.5,
      color: C.secondary,
      fontWeight: '600',
    },

    listContent: {
      paddingBottom: 116,
    },

    // EMPLOYEE CARD
    employeeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: C.border,
      padding: 14,
      marginBottom: 10,
      minHeight: 86,
    },

    cardPressed: {
      opacity: 0.78,
    },

    avatar: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: C.avatarBackground,
    },

    avatarFallback: {
      alignItems: 'center',
      justifyContent: 'center',
    },

    avatarInitials: {
      fontSize: 16,
      fontWeight: '700',
      color: C.avatarText,
    },

    employeeInfo: {
      flex: 1,
      marginLeft: 12,
      minWidth: 0,
    },

    employeeName: {
      fontSize: 15.5,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.1,
    },

    employeePosition: {
      fontSize: 12.5,
      color: C.secondary,
      marginTop: 2,
      fontWeight: '500',
    },

    employeeMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4,
    },

    employeeCode: {
      fontSize: 11.5,
      fontWeight: '700',
      color: C.primaryDark,
    },

    employeeDate: {
      fontSize: 11,
      fontWeight: '500',
      color: C.muted,
    },

    employeeRight: {
      alignItems: 'flex-end',
      marginLeft: 8,
    },

    // BIOMETRIC / QR BADGE
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },

    badgeFace: {
      backgroundColor: C.greenLight,
    },

    badgeQr: {
      backgroundColor: C.blueLight,
    },

    badgeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },

    badgeText: {
      fontSize: 11,
      fontWeight: '700',
    },

    // LOADING / ERROR
    centerState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 25,
    },

    stateText: {
      color: C.secondary,
      fontSize: 13.5,
      marginTop: 12,
      fontWeight: '500',
    },

    errorText: {
      color: C.red,
      textAlign: 'center',
      marginTop: 12,
      fontSize: 13.5,
      fontWeight: '500',
    },

    retryButton: {
      backgroundColor: C.primary,
      paddingHorizontal: 22,
      paddingVertical: 11,
      borderRadius: 999,
      marginTop: 16,
    },

    retryText: {
      fontWeight: '700',
      color: '#171717',
    },

    // EMPTY STATE
    emptyList: {
      flexGrow: 1,
      justifyContent: 'center',
    },

    emptyState: {
      alignItems: 'center',
      paddingHorizontal: 24,
      paddingVertical: 40,
    },

    emptyIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },

    emptyTitle: {
      fontSize: 16.5,
      fontWeight: '700',
      color: C.text,
    },

    emptyDescription: {
      fontSize: 13,
      lineHeight: 19,
      color: C.secondary,
      textAlign: 'center',
      marginTop: 6,
    },

    emptyAddButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: C.primary,
      borderRadius: 999,
      paddingHorizontal: 18,
      paddingVertical: 11,
      marginTop: 18,
    },

    emptyAddText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#171717',
    },

    listFooter: {
      textAlign: 'center',
      fontSize: 12.5,
      color: C.secondary,
      fontWeight: '600',
      paddingVertical: 14,
    },

    // CALENDAR MODAL (HISTORY.TSX STYLE)
    calendarOverlay: {
      flex: 1,
      backgroundColor: C.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 18,
    },

    calendarModal: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: C.card,
      borderRadius: 28,
      padding: 20,
      borderWidth: 1,
      borderColor: C.border,
      elevation: 15,
    },

    calendarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },

    calendarEyebrow: {
      fontSize: 11,
      fontWeight: '700',
      color: C.primaryDark,
      letterSpacing: 0.9,
      marginBottom: 3,
    },

    calendarTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: C.text,
    },

    calendarCloseButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: C.graySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 10,
    },

    modeRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 12,
    },

    modeButton: {
      flex: 1,
      height: 38,
      borderRadius: 19,
      backgroundColor: C.graySoft,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    modeButtonActive: {
      backgroundColor: C.primary,
      borderColor: C.primary,
    },

    modeButtonText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: C.secondary,
    },

    modeButtonTextActive: {
      color: '#171717',
      fontWeight: '700',
    },

    calendarSelectedDate: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: C.primary,
      backgroundColor: C.primarySoft,
      marginBottom: 14,
    },

    calendarSelectedDateText: {
      color: C.text,
      fontSize: 14,
      fontWeight: '700',
    },

    calendarMonthNavigation: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },

    calendarMonthArrow: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: C.graySoft,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarMonthTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: C.text,
    },

    calendarWeekDays: {
      flexDirection: 'row',
      marginBottom: 6,
    },

    calendarWeekDayCell: {
      width: '14.2857%',
      alignItems: 'center',
      paddingVertical: 6,
    },

    calendarWeekDayText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: C.sub,
    },

    calendarGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },

    calendarDay: {
      width: '14.2857%',
      aspectRatio: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 999,
    },

    calendarDaySelected: {
      backgroundColor: C.primary,
    },

    calendarDayToday: {
      borderWidth: 1.5,
      borderColor: C.primary,
    },

    calendarDayText: {
      fontSize: 14,
      fontWeight: '500',
      color: C.text,
    },

    calendarDayTextSelected: {
      color: '#171717',
      fontWeight: '700',
    },

    calendarDayTextToday: {
      color: C.primaryDark,
      fontWeight: '700',
    },

    calendarFooter: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 16,
    },

    calendarResetButton: {
      flex: 1,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.graySoft,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarResetText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: C.red,
    },

    calendarTodayButton: {
      flex: 1,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.primarySoft,
      borderWidth: 1,
      borderColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarTodayText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: C.text,
    },
  });

// ==========================================
// SCREEN
// ==========================================

export default function EmployeesScreen() {
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();

  const C = useMemo<EmployeeColors>(
    () => ({
      primary: colors.primary,
      primaryDark: colors.primaryDark,
      primarySoft: isDark ? '#332B13' : '#FEF6DC',

      background: isDark ? '#000000' : '#F6F7F9',
      card: isDark ? '#111111' : '#FFFFFF',
      surface: isDark ? '#1A1A1A' : '#ECEEF2',
      graySoft: isDark ? '#1A1A1A' : '#F2F4F7',

      overlay: isDark
        ? 'rgba(0, 0, 0, 0.78)'
        : 'rgba(16, 24, 40, 0.55)',

      text: isDark ? '#FFFFFF' : '#171A21',
      secondary: isDark ? '#B3B3B3' : '#697386',
      muted: isDark ? '#888888' : '#9AA2AF',

      border: isDark ? '#292929' : '#EAECF0',

      green: isDark ? '#45D49A' : '#16A36A',
      greenLight: isDark ? '#123B2B' : '#E8F7EF',

      red: isDark ? '#FF7378' : '#DC5555',
      redLight: isDark ? '#3A1717' : '#FDECEC',

      blue: isDark ? '#60A5FA' : '#2563EB',
      blueLight: isDark ? '#172554' : '#DBEAFE',

      avatarBackground: isDark ? '#332B13' : '#F9F4E3',
      avatarText: isDark ? '#FBBF24' : '#D9A900',
    }),
    [isDark, colors],
  );

  const styles = useMemo(() => createStyles(C), [C]);

  // STATES
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');

  // DATE FILTER STATES (CALENDAR MODAL)
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('recent');
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [draftDate, setDraftDate] = useState<string>('');
  const [calendarMonth, setCalendarMonth] = useState(new Date().getMonth());
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // LOAD EMPLOYEES
  const loadEmployees = useCallback(async () => {
    try {
      setError('');
      const result = await getAllEmployees();
      setEmployees(Array.isArray(result) ? result : []);
    } catch (err) {
      console.error('LOAD EMPLOYEES ERROR:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger la liste des employés.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadEmployees();
    }, [loadEmployees]),
  );

  // REFRESH
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadEmployees();
  }, [loadEmployees]);

  // CALENDAR HELPERS
  const syncCalendarToDate = useCallback((isoDate: string) => {
    const parsed = parseISODate(isoDate) ?? new Date();
    setCalendarYear(parsed.getFullYear());
    setCalendarMonth(parsed.getMonth());
  }, []);

  const openCalendar = useCallback(() => {
    const initial = selectedDate || todayISO();
    setDraftDate(selectedDate);
    syncCalendarToDate(initial);
    setCalendarVisible(true);
  }, [selectedDate, syncCalendarToDate]);

  const closeCalendar = useCallback(() => {
    setCalendarVisible(false);
  }, []);

  const changeCalendarMonth = useCallback((offset: number) => {
    setCalendarMonth(prevMonth => {
      const total = calendarYear * 12 + prevMonth + offset;
      const nextYear = Math.floor(total / 12);
      const nextMonth = ((total % 12) + 12) % 12;
      setCalendarYear(nextYear);
      return nextMonth;
    });
  }, [calendarYear]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calendarYear, calendarMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

    const cells: { key: string; day: number | null; iso: string }[] = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ key: `empty-${i}`, day: null, iso: '' });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calendarYear}-${padNumber(calendarMonth + 1)}-${padNumber(day)}`;
      cells.push({ key: iso, day, iso });
    }

    return cells;
  }, [calendarMonth, calendarYear]);

  const selectCalendarDate = useCallback((iso: string) => {
    setDraftDate(iso);
    setSelectedDate(iso);
    setCalendarVisible(false);
  }, []);

  const clearCalendarDate = useCallback(() => {
    setDraftDate('');
    setSelectedDate('');
    setCalendarVisible(false);
  }, []);

  const selectTodayInCalendar = useCallback(() => {
    const nowIso = todayISO();
    syncCalendarToDate(nowIso);
    setDraftDate(nowIso);
    setSelectedDate(nowIso);
    setCalendarVisible(false);
  }, [syncCalendarToDate]);

  // STATISTICS
  const faceCount = useMemo(
    () => employees.filter(hasFacialTemplate).length,
    [employees],
  );

  const qrCount = useMemo(
    () => employees.filter(hasQrCode).length,
    [employees],
  );

  // SEARCH + FILTER + DATE FILTER
  const filteredEmployees = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return employees.filter(employee => {
      if (filter === 'face' && !hasFacialTemplate(employee)) return false;
      if (filter === 'qr' && !hasQrCode(employee)) return false;

      if (selectedDate) {
        const empIso = getEmployeeDateISO(employee);
        if (!empIso) return false;
        if (dateFilterMode === 'recent' && empIso < selectedDate) return false;
        if (dateFilterMode === 'ancien' && empIso > selectedDate) return false;
      }

      if (!keyword) return true;

      const fullName =
        `${employee.first_name ?? ''} ${employee.last_name ?? ''}`.toLowerCase();

      return (
        fullName.includes(keyword) ||
        (employee.employee_code ?? '').toLowerCase().includes(keyword) ||
        (employee.phone ?? '').toLowerCase().includes(keyword) ||
        (employee.email ?? '').toLowerCase().includes(keyword) ||
        (employee.position ?? '').toLowerCase().includes(keyword) ||
        (employee.department ?? '').toLowerCase().includes(keyword)
      );
    });
  }, [employees, search, filter, selectedDate, dateFilterMode]);

  // NAVIGATION
  const openEmployee = (employee: Employee) => {
    router.push({
      pathname: '/employees/details',
      params: { id: String(employee.id) },
    });
  };

  const openAddEmployee = () => {
    router.push('/employees/add');
  };

  // EMPLOYEE ITEM
  const renderEmployee = ({ item }: { item: Employee }) => {
    const hasFace = hasFacialTemplate(item);
    const hasQr = hasQrCode(item);
    const createdIso = getEmployeeDateISO(item);

    return (
      <Pressable
        style={({ pressed }) => [
          styles.employeeCard,
          pressed && styles.cardPressed,
        ]}
        onPress={() => openEmployee(item)}
      >
        {item.photo_uri ? (
          <Image
            source={{ uri: item.photo_uri }}
            style={styles.avatar}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitials}>{getInitials(item)}</Text>
          </View>
        )}

        <View style={styles.employeeInfo}>
          <Text style={styles.employeeName} numberOfLines={1}>
            {item.first_name} {item.last_name}
          </Text>

          <Text style={styles.employeePosition} numberOfLines={1}>
            {item.position || 'Poste non renseigné'}
          </Text>

          <View style={styles.employeeMetaRow}>
            <Text style={styles.employeeCode} numberOfLines={1}>
              {item.employee_code || 'Sans code'}
            </Text>
            {createdIso ? (
              <Text style={styles.employeeDate} numberOfLines={1}>
                · Ajouté le {formatDisplayDate(createdIso)}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.employeeRight}>
          <View
            style={[
              styles.badge,
              hasFace ? styles.badgeFace : styles.badgeQr,
            ]}
          >
            <View
              style={[
                styles.badgeDot,
                { backgroundColor: hasFace ? C.green : C.blue },
              ]}
            />

            <Text
              style={[
                styles.badgeText,
                { color: hasFace ? C.green : C.blue },
              ]}
            >
              {hasFace ? 'Visage OK' : hasQr ? 'QR OK' : 'Sans QR'}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={18}
            color={C.secondary}
            style={{ marginTop: 6 }}
          />
        </View>
      </Pressable>
    );
  };

  const todayStr = todayISO();

  // RENDER
  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.background}
        translucent={true}
      />

      <View
        style={[
          styles.container,
          { paddingTop: Math.max(insets.top, 0) + 12 },
        ]}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerBrand}>LIFE&apos;S ART</Text>
            <Text style={styles.headerTitle}>Employés</Text>
            <Text style={styles.headerSubtitle}>
              Gérez les membres de votre équipe
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.addButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={openAddEmployee}
            accessibilityRole="button"
            accessibilityLabel="Ajouter un employé"
          >
            <Ionicons name="add" size={26} color="#171717" />
          </Pressable>
        </View>

        {/* STATISTICS */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{employees.length}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statValueRow}>
              <View style={[styles.statDot, { backgroundColor: C.green }]} />
              <Text style={styles.statValue}>{faceCount}</Text>
            </View>
            <Text style={styles.statLabel}>Avec visage</Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statValueRow}>
              <View style={[styles.statDot, { backgroundColor: C.blue }]} />
              <Text style={styles.statValue}>{qrCount}</Text>
            </View>
            <Text style={styles.statLabel}>Avec QR code</Text>
          </View>
        </View>

        {/* SEARCH + CALENDAR ICON */}
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={20} color={C.secondary} />

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Rechercher un employé..."
            placeholderTextColor={C.muted}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />

          {search.length > 0 && (
            <Pressable
              onPress={() => setSearch('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
            >
              <Ionicons name="close-circle" size={19} color={C.muted} />
            </Pressable>
          )}

          <TouchableOpacity
            style={[
              styles.searchCalendarButton,
              selectedDate ? styles.searchCalendarButtonActive : null,
            ]}
            onPress={openCalendar}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Filtrer par date"
          >
            <Feather
              name="calendar"
              size={18}
              color={selectedDate ? C.primaryDark : C.text}
            />
          </TouchableOpacity>
        </View>

        {/* FILTERS */}
        <View style={styles.filtersRow}>
          <Pressable
            style={[
              styles.filterChip,
              filter === 'all' && styles.filterChipActive,
            ]}
            onPress={() => setFilter('all')}
          >
            <Text
              style={[
                styles.filterChipText,
                filter === 'all' && styles.filterChipTextActive,
              ]}
            >
              Tous
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterChip,
              filter === 'face' && styles.filterChipActive,
            ]}
            onPress={() => setFilter('face')}
          >
            <Text
              style={[
                styles.filterChipText,
                filter === 'face' && styles.filterChipTextActive,
              ]}
            >
              Avec visage
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterChip,
              filter === 'qr' && styles.filterChipActive,
            ]}
            onPress={() => setFilter('qr')}
          >
            <Text
              style={[
                styles.filterChipText,
                filter === 'qr' && styles.filterChipTextActive,
              ]}
            >
              Avec QR code
            </Text>
          </Pressable>

          {selectedDate && (
            <Pressable
              style={[styles.filterChip, styles.filterChipActive]}
              onPress={() => setSelectedDate('')}
            >
              <Feather name="calendar" size={13} color="#171717" />
              <Text style={styles.filterChipTextActive}>
                {dateFilterMode === 'recent' ? 'Récent ≥ ' : 'Ancien ≤ '}
                {formatDisplayDate(selectedDate)}
              </Text>
              <Ionicons name="close" size={14} color="#171717" />
            </Pressable>
          )}
        </View>

        {/* LIST HEADER */}
        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>Liste des employés</Text>
          <Text style={styles.listCount}>
            {filteredEmployees.length} affiché(s)
          </Text>
        </View>

        {/* EMPLOYEES LIST */}
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={C.primary} />
            <Text style={styles.stateText}>Chargement des employés...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={42} color={C.red} />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => {
                setLoading(true);
                void loadEmployees();
              }}
            >
              <Text style={styles.retryText}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={filteredEmployees}
            keyExtractor={item => String(item.id)}
            renderItem={renderEmployee}
            contentContainerStyle={
              filteredEmployees.length === 0
                ? styles.emptyList
                : styles.listContent
            }
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={C.primary}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <View style={styles.emptyIcon}>
                  <Ionicons name="people-outline" size={34} color={C.muted} />
                </View>

                <Text style={styles.emptyTitle}>
                  {search || filter !== 'all' || selectedDate
                    ? 'Aucun résultat'
                    : 'Aucun employé enregistré'}
                </Text>

                <Text style={styles.emptyDescription}>
                  {search || filter !== 'all' || selectedDate
                    ? 'Essayez un autre filtre, date ou mot-clé.'
                    : 'Ajoutez votre premier employé pour commencer.'}
                </Text>

                {!search && filter === 'all' && !selectedDate && (
                  <Pressable
                    style={styles.emptyAddButton}
                    onPress={openAddEmployee}
                  >
                    <Ionicons name="add" size={18} color="#171717" />
                    <Text style={styles.emptyAddText}>Ajouter un employé</Text>
                  </Pressable>
                )}
              </View>
            }
            ListFooterComponent={
              filteredEmployees.length > 0 ? (
                <Text style={styles.listFooter}>Fin de la liste</Text>
              ) : null
            }
          />
        )}
      </View>

      {/* CALENDAR MODAL (HISTORY.TSX STYLE) */}
      <Modal
        visible={calendarVisible}
        transparent
        animationType="fade"
        onRequestClose={closeCalendar}
      >
        <View style={styles.calendarOverlay}>
          <View style={styles.calendarModal}>
            <View style={styles.calendarHeader}>
              <View>
                <Text style={styles.calendarEyebrow}>FILTRE EMPLOYÉS</Text>
                <Text style={styles.calendarTitle}>Choisir une date</Text>
              </View>
              <TouchableOpacity
                style={styles.calendarCloseButton}
                onPress={closeCalendar}
                activeOpacity={0.8}
              >
                <Feather name="x" size={18} color={C.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modeRow}>
              <Pressable
                style={[
                  styles.modeButton,
                  dateFilterMode === 'recent' && styles.modeButtonActive,
                ]}
                onPress={() => setDateFilterMode('recent')}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    dateFilterMode === 'recent' && styles.modeButtonTextActive,
                  ]}
                >
                  Récents (≥)
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.modeButton,
                  dateFilterMode === 'ancien' && styles.modeButtonActive,
                ]}
                onPress={() => setDateFilterMode('ancien')}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    dateFilterMode === 'ancien' && styles.modeButtonTextActive,
                  ]}
                >
                  Anciens (≤)
                </Text>
              </Pressable>
            </View>

            <View style={styles.calendarSelectedDate}>
              <Feather name="calendar" size={16} color={C.primaryDark} />
              <Text style={styles.calendarSelectedDateText}>
                {draftDate || selectedDate
                  ? `${dateFilterMode === 'recent' ? 'Depuis le' : 'Avant le'} ${formatDisplayDate(draftDate || selectedDate)}`
                  : 'Toutes les dates'}
              </Text>
            </View>

            <View style={styles.calendarMonthNavigation}>
              <TouchableOpacity
                style={styles.calendarMonthArrow}
                onPress={() => changeCalendarMonth(-1)}
                activeOpacity={0.8}
              >
                <Feather name="chevron-left" size={20} color={C.text} />
              </TouchableOpacity>
              <Text style={styles.calendarMonthTitle}>
                {MONTHS[calendarMonth]} {calendarYear}
              </Text>
              <TouchableOpacity
                style={styles.calendarMonthArrow}
                onPress={() => changeCalendarMonth(1)}
                activeOpacity={0.8}
              >
                <Feather name="chevron-right" size={20} color={C.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.calendarWeekDays}>
              {WEEK_DAYS.map(day => (
                <View key={day} style={styles.calendarWeekDayCell}>
                  <Text style={styles.calendarWeekDayText}>{day}</Text>
                </View>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map(cell => {
                if (!cell.day) {
                  return <View key={cell.key} style={styles.calendarDay} />;
                }

                const isSelected = cell.iso === (draftDate || selectedDate);
                const isToday = cell.iso === todayStr;

                return (
                  <TouchableOpacity
                    key={cell.key}
                    style={[
                      styles.calendarDay,
                      isToday && !isSelected && styles.calendarDayToday,
                      isSelected && styles.calendarDaySelected,
                    ]}
                    onPress={() => selectCalendarDate(cell.iso)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        isToday && !isSelected && styles.calendarDayTextToday,
                        isSelected && styles.calendarDayTextSelected,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <TouchableOpacity
                style={styles.calendarResetButton}
                onPress={clearCalendarDate}
                activeOpacity={0.8}
              >
                <Text style={styles.calendarResetText}>Effacer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.calendarTodayButton}
                onPress={selectTodayInCalendar}
                activeOpacity={0.8}
              >
                <Text style={styles.calendarTodayText}>Aujourd&apos;hui</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}