/**
 * LIFE'S ART STAFF
 * HISTORY SCREEN — Historique des présences
 * File: app/(tabs)/history.tsx
 *
 * SQLITE OFFLINE
 * LIGHT / DARK THEME
 * ANDROID EDGE-TO-EDGE SAFE AREA COMPATIBLE
 *
 * FEATURES:
 * - Recherche employé / matricule / date / méthode / statut
 * - Filtre statut sans icônes
 * - Compteur par statut
 * - Regroupement des jours de congé en une seule période
 * - Calendar icon filtre période
 * - Custom Calendar Modal
 * - Pagination (10 éléments par page)
 * - Photo employé
 * - Entrée / Sortie sans icônes dans les cards
 * - Badge statut sans icône
 * - QR Code / Facial / Manuel (avec traçabilité Entrée / Sortie si distinctes)
 * - Suppression sécurisée
 * - Suppression complète d'une période de congé regroupée
 * - Pull to refresh
 * - Custom message modal (no Alert)
 * - Attendance success modal popup (QR Code & Reconnaissance faciale)
 * - Most recent first
 */

import React, {
  useCallback,
  useEffect,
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
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';

import { useTheme } from '../../contexts/ThemeContext';

import {
  getAttendanceHistory,
  deleteAttendance,
  type AttendanceWithEmployee,
  type AttendanceStatus,
} from '../../database/attendance';

// ======================================================
// TYPES
// ======================================================

type StatusFilter = 'all' | AttendanceStatus;

type EmployeeHistory = AttendanceWithEmployee & {
  photo_uri?: string | null;
  check_in?: string | null;
  check_out?: string | null;
};

type HistoryItem = EmployeeHistory & {
  _groupedIds?: number[];
  _periodStart?: string;
  _periodEnd?: string;
};

type HistoryColors = {
  bg: string;
  card: string;
  text: string;
  sub: string;
  border: string;
  primary: string;
  primarySoft: string;
  primaryDark: string;
  input: string;
  graySoft: string;
  green: string;
  greenSoft: string;
  red: string;
  redSoft: string;
  orange: string;
  orangeSoft: string;
  blue: string;
  blueSoft: string;
  purple: string;
  purpleSoft: string;
  overlay: string;
  softBackground: string;
};

type MessageType = 'success' | 'error' | 'info';

type AttendanceAction = 'check_in' | 'check_out';
type AttendanceSource = 'qrcode' | 'facial';

type AttendanceSuccessModalState = {
  visible: boolean;
  source: AttendanceSource;
  action: AttendanceAction;
  employeeName: string;
  employeeCode: string;
  photoUri: string | null;
  time: string;
  confidence?: string;
  message: string;
};

const INITIAL_SUCCESS_MODAL: AttendanceSuccessModalState = {
  visible: false,
  source: 'qrcode',
  action: 'check_in',
  employeeName: '',
  employeeCode: '',
  photoUri: null,
  time: '--:--',
  confidence: undefined,
  message: '',
};

const PAGE_SIZE = 10;

const WEEK_DAYS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

const MONTHS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

const STATUS_OPTIONS: {
  key: StatusFilter;
  label: string;
}[] = [
  { key: 'all', label: 'Tous' },
  { key: 'present', label: 'Présence' },
  { key: 'late', label: 'Retard' },
  { key: 'absent', label: 'Absence' },
  { key: 'leave', label: 'Congé' },
  { key: 'holiday', label: 'Jour férié' },
];

// ======================================================
// HELPERS
// ======================================================

const normalizeText = (value: unknown): string =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const padNumber = (value: number) =>
  String(value).padStart(2, '0');

const formatDate = (date: Date) =>
  `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`;

const today = () => formatDate(new Date());

const formatDisplayDate = (value: string) => {
  if (!value) return '';
  const parts = value.split('-');

  return parts.length === 3
    ? `${parts[2]}/${parts[1]}/${parts[0]}`
    : value;
};

const isValidDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);

  if (month < 1 || month > 12 || day < 1) return false;

  return day <= new Date(year, month, 0).getDate();
};

const parseISODate = (value: string) => {
  if (!isValidDate(value)) return null;

  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day);
};

const getInitials = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts[1]?.charAt(0) ?? '';
  return `${first}${last}`.toUpperCase() || 'EM';
};

const getStatusLabel = (
  status: AttendanceStatus | string | null | undefined,
): string => {
  switch (status) {
    case 'present': return 'Présence';
    case 'late': return 'Retard';
    case 'absent': return 'Absence';
    case 'leave': return 'Congé';
    case 'holiday': return 'Jour férié';
    default: return 'Non défini';
  }
};

// ======================================================
// STATUS BADGE COLORS (UNCHANGED)
// ======================================================

const getStatusColors = (
  status: AttendanceStatus | string | null | undefined,
  isDark: boolean,
) => {
  switch (status) {
    case 'present':
      return {
        background: isDark ? '#123B2B' : '#D1FADF',
        text: isDark ? '#45D49A' : '#027A48',
      };

    case 'late':
      return {
        background: isDark ? '#3A1717' : '#FEE4E2',
        text: isDark ? '#FF7378' : '#D92D20',
      };

    case 'absent':
      return {
        background: isDark ? '#3A1717' : '#FEE4E2',
        text: isDark ? '#FF7378' : '#D92D20',
      };

    case 'leave':
      return {
        background: isDark ? '#3D3210' : '#FEF0C7',
        text: isDark ? '#FFD666' : '#B54708',
      };

    case 'holiday':
      return {
        background: isDark ? '#382619' : '#F1E2D3',
        text: isDark ? '#D6A77A' : '#8B5E34',
      };

    default:
      return {
        background: isDark ? '#1A1A1A' : '#F2F4F7',
        text: isDark ? '#AAAAAA' : '#667085',
      };
  }
};

const getMethodLabel = (method: string | null | undefined) => {
  switch (method) {
    case 'qrcode': return 'QR Code';
    case 'facial': return 'Reconnaissance faciale';
    case 'manual': return 'Manuel';
    default: return method || 'Non défini';
  }
};

const getItemMethodLabel = (item: HistoryItem): string => {
  const inMethod = item.check_in_method ?? item.method;
  const outMethod = item.check_out_method;

  if (item.check_out && outMethod && inMethod && outMethod !== inMethod) {
    return `Entrée : ${getMethodLabel(inMethod)} · Sortie : ${getMethodLabel(outMethod)}`;
  }

  return getMethodLabel(inMethod);
};

const addDays = (value: string, amount: number): string => {
  const date = parseISODate(value);

  if (!date) return value;

  date.setDate(date.getDate() + amount);

  return formatDate(date);
};

const getEmployeeKey = (item: EmployeeHistory): string => {
  const code = String(item.employee_code ?? '').trim();

  if (code) return `code:${code.toLowerCase()}`;

  const name = normalizeText(
    `${item.first_name ?? ''} ${item.last_name ?? ''}`,
  );

  return `name:${name}`;
};

// Regroupe les congés consécutifs d'un même employé, puis trie du plus récent au plus ancien.
const groupLeavePeriods = (
  source: EmployeeHistory[],
): HistoryItem[] => {
  const normalItems: HistoryItem[] = [];
  const leaveByEmployee = new Map<string, EmployeeHistory[]>();

  source.forEach(item => {
    if (item.status !== 'leave') {
      normalItems.push({
        ...item,
        _groupedIds: [item.id],
        _periodStart: String(item.attendance_date ?? ''),
        _periodEnd: String(item.attendance_date ?? ''),
      });
      return;
    }

    const key = getEmployeeKey(item);
    const current = leaveByEmployee.get(key) ?? [];

    current.push(item);
    leaveByEmployee.set(key, current);
  });

  leaveByEmployee.forEach(employeeLeaves => {
    const sorted = [...employeeLeaves].sort((a, b) =>
      String(a.attendance_date ?? '').localeCompare(
        String(b.attendance_date ?? ''),
      ),
    );

    let period: EmployeeHistory[] = [];

    const savePeriod = () => {
      if (period.length === 0) return;

      const uniqueByDate = new Map<string, EmployeeHistory>();

      period.forEach(row => {
        const date = String(row.attendance_date ?? '');

        if (!uniqueByDate.has(date)) {
          uniqueByDate.set(date, row);
        }
      });

      const uniqueRows = [...uniqueByDate.values()].sort((a, b) =>
        String(a.attendance_date ?? '').localeCompare(
          String(b.attendance_date ?? ''),
        ),
      );

      const first = uniqueRows[0];
      const last = uniqueRows[uniqueRows.length - 1];

      normalItems.push({
        ...last,
        _groupedIds: uniqueRows.map(row => row.id),
        _periodStart: String(first.attendance_date ?? ''),
        _periodEnd: String(last.attendance_date ?? ''),
      });

      period = [];
    };

    sorted.forEach(row => {
      const currentDate = String(row.attendance_date ?? '');

      if (!isValidDate(currentDate)) {
        savePeriod();

        normalItems.push({
          ...row,
          _groupedIds: [row.id],
          _periodStart: currentDate,
          _periodEnd: currentDate,
        });

        return;
      }

      if (period.length === 0) {
        period.push(row);
        return;
      }

      const previousDate = String(
        period[period.length - 1].attendance_date ?? '',
      );

      const expectedNextDate = addDays(previousDate, 1);

      if (currentDate === previousDate || currentDate === expectedNextDate) {
        period.push(row);
      } else {
        savePeriod();
        period.push(row);
      }
    });

    savePeriod();
  });

  // Plus récent en premier
  return normalItems.sort((a, b) => {
    const dateA = String(b._periodEnd ?? b._periodStart ?? b.attendance_date ?? '');
    const dateB = String(a._periodEnd ?? a._periodStart ?? a.attendance_date ?? '');
    const dateCmp = dateA.localeCompare(dateB);
    if (dateCmp !== 0) return dateCmp;

    const timeA = String(b.check_in ?? '');
    const timeB = String(a.check_in ?? '');
    const timeCmp = timeA.localeCompare(timeB);
    if (timeCmp !== 0) return timeCmp;

    return Number(b.id ?? 0) - Number(a.id ?? 0);
  });
};

const getItemDateStart = (item: HistoryItem): string =>
  item._periodStart ?? String(item.attendance_date ?? '');

const getItemDateEnd = (item: HistoryItem): string =>
  item._periodEnd ?? String(item.attendance_date ?? '');

const getItemDateLabel = (item: HistoryItem): string => {
  const start = getItemDateStart(item);
  const end = getItemDateEnd(item);

  if (item.status === 'leave' && start && end && start !== end) {
    return `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`;
  }

  return formatDisplayDate(start);
};

// ======================================================
// STYLES — GOOGLE MATERIAL 3 INSPIRED
// ======================================================

const createStyles = (C: HistoryColors) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: C.bg,
    },

    header: {
      paddingHorizontal: 20,
      paddingBottom: 10,
      backgroundColor: C.bg,
    },

    title: {
      fontSize: 26,
      fontWeight: '700',
      letterSpacing: -0.4,
      color: C.text,
    },

    subtitle: {
      fontSize: 13,
      color: C.sub,
      marginTop: 2,
      fontWeight: '500',
    },

    filterContainer: {
      backgroundColor: C.card,
      marginHorizontal: 16,
      marginBottom: 12,
      borderRadius: 24,
      padding: 14,
      borderWidth: 1,
      borderColor: C.border,
    },

    searchBox: {
      height: 50,
      borderRadius: 25,
      backgroundColor: C.input,
      borderWidth: 1,
      borderColor: C.border,
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 16,
      paddingRight: 6,
      gap: 10,
    },

    searchInput: {
      flex: 1,
      height: '100%',
      color: C.text,
      fontSize: 15,
      paddingVertical: 0,
    },

    clearSearch: {
      padding: 6,
      borderRadius: 999,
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

    activePeriodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: C.primarySoft,
      borderWidth: 1,
      borderColor: C.primary,
    },

    activePeriodLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },

    activePeriodText: {
      fontSize: 13,
      fontWeight: '700',
      color: C.text,
    },

    activePeriodClear: {
      padding: 4,
    },

    filterHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
      marginBottom: 10,
      paddingHorizontal: 2,
    },

    filterTitle: {
      color: C.sub,
      fontSize: 12,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },

    resetText: {
      color: C.primaryDark,
      fontSize: 12.5,
      fontWeight: '700',
    },

    statusFiltersContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingRight: 4,
    },

    statusFilterChip: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor: C.input,
      borderWidth: 1,
      borderColor: C.border,
    },

    statusFilterChipActive: {
      backgroundColor: C.primary,
      borderColor: C.primary,
    },

    statusFilterText: {
      color: C.text,
      fontSize: 13,
      fontWeight: '600',
    },

    statusFilterTextActive: {
      color: '#171717',
      fontWeight: '700',
    },

    statusCount: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: C.graySoft,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 5,
      marginLeft: 7,
    },

    statusCountActive: {
      backgroundColor: 'rgba(23,23,23,0.14)',
    },

    statusCountText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: C.sub,
    },

    statusCountTextActive: {
      color: '#171717',
    },

    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.border,
      marginTop: 12,
      paddingTop: 10,
    },

    resultText: {
      color: C.sub,
      fontSize: 12.5,
      fontWeight: '600',
    },

    resultBadge: {
      minWidth: 28,
      height: 24,
      borderRadius: 12,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 9,
    },

    resultBadgeText: {
      color: '#171717',
      fontSize: 12.5,
      fontWeight: '700',
    },

    listContent: {
      paddingHorizontal: 16,
      paddingBottom: 124,
    },

    emptyListContent: {
      flexGrow: 1,
    },

    card: {
      backgroundColor: C.card,
      borderRadius: 20,
      padding: 16,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
    },

    avatar: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    avatarInitial: {
      color: '#171717',
      fontSize: 16,
      fontWeight: '700',
    },

    employeeInfo: {
      flex: 1,
      marginLeft: 12,
    },

    name: {
      fontSize: 16,
      fontWeight: '600',
      color: C.text,
      letterSpacing: -0.1,
    },

    code: {
      fontSize: 12.5,
      color: C.sub,
      marginTop: 2,
      fontWeight: '500',
    },

    deleteBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: C.redSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: C.border,
      marginVertical: 12,
    },

    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },

    statusBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },

    statusBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 0.2,
    },

    row: {
      flexDirection: 'row',
      gap: 10,
    },

    col: {
      flex: 1,
      backgroundColor: C.input,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
    },

    badge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },

    badgeGreen: {
      backgroundColor: C.greenSoft,
    },

    badgeYellow: {
      backgroundColor: C.primarySoft,
    },

    badgeGray: {
      backgroundColor: C.graySoft,
    },

    badgeText: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.5,
    },

    time: {
      fontSize: 16,
      fontWeight: '700',
      color: C.text,
      marginTop: 6,
    },

    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },

    dateText: {
      fontSize: 12.5,
      color: C.sub,
      fontWeight: '500',
    },

    dot: {
      width: 3.5,
      height: 3.5,
      borderRadius: 2,
      backgroundColor: C.sub,
      opacity: 0.7,
    },

    pagination: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginTop: 4,
      marginBottom: 12,
    },

    paginationInfo: {
      fontSize: 12.5,
      color: C.sub,
      fontWeight: '600',
    },

    paginationControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },

    pageArrow: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    pageDisabled: {
      backgroundColor: C.graySoft,
      opacity: 0.6,
    },

    pageNumber: {
      minWidth: 56,
      alignItems: 'center',
    },

    pageNumberText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: C.text,
    },

    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },

    loadingText: {
      color: C.sub,
      marginTop: 10,
      fontSize: 14,
      fontWeight: '500',
    },

    empty: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 56,
    },

    emptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: C.graySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },

    emptyTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: C.text,
    },

    emptySub: {
      fontSize: 13.5,
      color: C.sub,
      textAlign: 'center',
      marginTop: 5,
      paddingHorizontal: 32,
      lineHeight: 19,
    },

    emptyResetButton: {
      backgroundColor: C.primarySoft,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 999,
      marginTop: 16,
    },

    emptyResetText: {
      color: C.text,
      fontSize: 13.5,
      fontWeight: '700',
    },

    // CALENDAR MODAL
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

    // DELETE & MESSAGE MODALS
    modalOverlay: {
      flex: 1,
      backgroundColor: C.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },

    modalContent: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: C.card,
      borderRadius: 28,
      padding: 22,
      borderWidth: 1,
      borderColor: C.border,
      elevation: 15,
    },

    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },

    modalHeaderDelete: {
      justifyContent: 'center',
      position: 'relative',
    },

    modalIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: C.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    modalIconDelete: {
      backgroundColor: C.redSoft,
    },

    modalClose: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.graySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    modalCloseAbsolute: {
      position: 'absolute',
      right: 0,
    },

    modalTitle: {
      color: C.text,
      fontSize: 20,
      fontWeight: '700',
      marginBottom: 8,
    },

    modalTitleCentered: {
      textAlign: 'center',
    },

    modalSubtitle: {
      color: C.sub,
      fontSize: 14,
      lineHeight: 21,
    },

    modalSubtitleCentered: {
      textAlign: 'center',
    },

    modalButtons: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 22,
    },

    cancelButton: {
      flex: 1,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.graySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    cancelButtonText: {
      color: C.text,
      fontSize: 14,
      fontWeight: '700',
    },

    deleteConfirmButton: {
      flex: 1,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.red,
      alignItems: 'center',
      justifyContent: 'center',
    },

    deleteConfirmText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },

    messageIconSuccess: {
      backgroundColor: C.greenSoft,
    },

    messageIconError: {
      backgroundColor: C.redSoft,
    },

    messageIconInfo: {
      backgroundColor: C.primarySoft,
    },

    messageButton: {
      height: 44,
      borderRadius: 22,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 22,
    },

    messageButtonText: {
      color: '#171717',
      fontSize: 14,
      fontWeight: '700',
    },

    // ATTENDANCE SUCCESS MODAL (QR CODE & FACIAL)
    successModalCard: {
      width: '100%',
      maxWidth: 370,
      backgroundColor: C.card,
      borderRadius: 28,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: C.green,
      elevation: 18,
    },

    successModalPhoto: {
      width: 90,
      height: 90,
      borderRadius: 45,
      borderWidth: 2.5,
      borderColor: C.green,
      backgroundColor: C.graySoft,
    },

    successModalAvatarFallback: {
      width: 90,
      height: 90,
      borderRadius: 45,
      borderWidth: 2.5,
      borderColor: C.green,
      backgroundColor: C.graySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    successModalAvatarText: {
      color: C.primary,
      fontSize: 28,
      fontWeight: '800',
    },

    successModalBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: C.greenSoft,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      marginTop: 12,
    },

    successModalBadgeText: {
      color: C.green,
      fontSize: 12,
      fontWeight: '700',
    },

    successModalTitle: {
      color: C.text,
      fontSize: 20,
      fontWeight: '700',
      marginTop: 10,
      textAlign: 'center',
    },

    successModalName: {
      color: C.green,
      fontSize: 16,
      fontWeight: '700',
      marginTop: 4,
      marginBottom: 6,
      textAlign: 'center',
    },

    successModalMessage: {
      color: C.text,
      fontSize: 13.5,
      lineHeight: 20,
      textAlign: 'center',
      marginBottom: 12,
    },

    successModalMeta: {
      color: C.sub,
      fontSize: 13,
      marginBottom: 4,
    },

    successModalButton: {
      width: '100%',
      height: 46,
      borderRadius: 23,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 18,
    },

    successModalButtonText: {
      color: '#171717',
      fontSize: 14,
      fontWeight: '700',
    },
  });

// ======================================================
// SCREEN
// ======================================================

export default function HistoryScreen() {
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{
    qrSuccess?: string;
    faceSuccess?: string;
    action?: string;
    employeeName?: string;
    employeeCode?: string;
    photoUri?: string;
    time?: string;
    confidence?: string;
    message?: string;
  }>();

  const C = useMemo<HistoryColors>(
    () => ({
      bg: isDark ? '#000000' : '#F6F7F9',
      card: isDark ? '#111111' : '#FFFFFF',
      primary: colors.primary,
      primarySoft: isDark ? '#332B13' : '#FEF6DC',
      primaryDark: isDark ? '#F4C542' : '#D9A900',
      text: isDark ? '#FFFFFF' : '#101828',
      sub: isDark ? '#B3B3B3' : '#667085',
      border: isDark ? '#292929' : '#EAECF0',
      green: isDark ? '#45D49A' : '#12B76A',
      greenSoft: isDark ? '#123B2B' : '#D1FADF',
      red: isDark ? '#FF7378' : '#F04438',
      redSoft: isDark ? '#3A1717' : '#FEE4E2',
      orange: isDark ? '#FFD166' : '#F79009',
      orangeSoft: isDark ? '#3A2B12' : '#FEF0C7',
      blue: isDark ? '#D0D0D0' : '#2E90FA',
      blueSoft: isDark ? '#292929' : '#D1E9FF',
      purple: isDark ? '#FBBF24' : '#7A5AF8',
      purpleSoft: isDark ? '#332B13' : '#E9D7FE',
      graySoft: isDark ? '#1A1A1A' : '#F2F4F7',
      input: isDark ? '#111111' : '#F8F9FB',
      softBackground: isDark ? '#171717' : '#FAFAF8',
      overlay: isDark
        ? 'rgba(0, 0, 0, 0.78)'
        : 'rgba(16, 24, 40, 0.55)',
    }),
    [isDark, colors],
  );

  const s = useMemo(() => createStyles(C), [C]);

  // STATES
  const [items, setItems] = useState<EmployeeHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);

  const [calendarVisible, setCalendarVisible] = useState(false);
  const [draftDate, setDraftDate] = useState<string>('');
  const [calendarMonth, setCalendarMonth] = useState(new Date().getMonth());
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());

  const [deleteVisible, setDeleteVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<HistoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // CUSTOM MESSAGE MODAL
  const [messageVisible, setMessageVisible] = useState(false);
  const [messageTitle, setMessageTitle] = useState('');
  const [messageText, setMessageText] = useState('');
  const [messageType, setMessageType] = useState<MessageType>('info');

  // ATTENDANCE SUCCESS MODAL (QR CODE & FACIAL)
  const [successModal, setSuccessModal] =
    useState<AttendanceSuccessModalState>(INITIAL_SUCCESS_MODAL);

  const showMessage = useCallback(
    (title: string, message: string, type: MessageType = 'info') => {
      setMessageTitle(title);
      setMessageText(message);
      setMessageType(type);
      setMessageVisible(true);
    },
    [],
  );

  const closeMessage = useCallback(() => {
    setMessageVisible(false);
  }, []);

  const closeSuccessModal = useCallback(() => {
    setSuccessModal(INITIAL_SUCCESS_MODAL);
    router.setParams({
      qrSuccess: undefined,
      faceSuccess: undefined,
      action: undefined,
      employeeName: undefined,
      employeeCode: undefined,
      photoUri: undefined,
      time: undefined,
      confidence: undefined,
      message: undefined,
    });
  }, [router]);

  // LOAD DATA
  const loadData = useCallback(
    async (showLoader = false) => {
      try {
        if (showLoader) setLoading(true);

        const attendance = await getAttendanceHistory();

        setItems(attendance as EmployeeHistory[]);
      } catch (error) {
        console.error('[HISTORY] load error:', error);

        showMessage(
          'Erreur',
          "Impossible de charger l'historique des présences.",
          'error',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showMessage],
  );

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  useEffect(() => {
    const isQr = params.qrSuccess === '1';
    const isFace = params.faceSuccess === '1';
    if (!isQr && !isFace) return;

    const source: AttendanceSource = isFace ? 'facial' : 'qrcode';
    const action: AttendanceAction =
      params.action === 'check_out' ? 'check_out' : 'check_in';

    const message =
      params.message ||
      (action === 'check_in'
        ? 'Votre arrivée a été enregistrée avec succès.'
        : 'Votre départ a été enregistré avec succès.');

    setSuccessModal({
      visible: true,
      source,
      action,
      employeeName: params.employeeName ? String(params.employeeName) : '',
      employeeCode: params.employeeCode ? String(params.employeeCode) : '',
      photoUri: params.photoUri ? String(params.photoUri) : null,
      time: params.time ? String(params.time) : '--:--',
      confidence: params.confidence ? String(params.confidence) : undefined,
      message: String(message),
    });
  }, [
    params.qrSuccess,
    params.faceSuccess,
    params.action,
    params.employeeName,
    params.employeeCode,
    params.photoUri,
    params.time,
    params.confidence,
    params.message,
  ]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const clearFilters = useCallback(() => {
    setSearch('');
    setStatusFilter('all');
    setSelectedDate('');
    setCurrentPage(1);
  }, []);

  // GROUPED HISTORY
  const groupedItems = useMemo(
    () => groupLeavePeriods(items),
    [items],
  );

  // STATUS COUNTS
  const statusCounts = useMemo(
    () => ({
      all: groupedItems.length,
      present: groupedItems.filter(i => i.status === 'present').length,
      late: groupedItems.filter(i => i.status === 'late').length,
      absent: groupedItems.filter(i => i.status === 'absent').length,
      leave: groupedItems.filter(i => i.status === 'leave').length,
      holiday: groupedItems.filter(i => i.status === 'holiday').length,
    }),
    [groupedItems],
  );

  // FILTERED DATA
  const filteredItems = useMemo(() => {
    const normalizedSearch = normalizeText(search);
    const validDate =
      selectedDate && isValidDate(selectedDate) ? selectedDate : '';

    return groupedItems.filter(item => {
      const employeeName = `${item.first_name ?? ''} ${item.last_name ?? ''}`;
      const employeeCode = item.employee_code ?? '';
      const attendanceDate = item.attendance_date ?? '';
      const inMethod = item.check_in_method ?? item.method ?? '';
      const outMethod = item.check_out_method ?? '';
      const status = item.status ?? '';

      const periodStart = getItemDateStart(item);
      const periodEnd = getItemDateEnd(item);

      const searchableText = normalizeText([
        employeeName,
        employeeCode,
        attendanceDate,
        periodStart,
        periodEnd,
        inMethod,
        outMethod,
        status,
        getStatusLabel(status),
        getItemMethodLabel(item),
        status === 'present' ? 'Présence Present' : '',
        status === 'late' ? 'Retard Late' : '',
        status === 'absent' ? 'Absence Absent' : '',
        status === 'leave' ? 'Congé Leave Vacances' : '',
        status === 'holiday' ? 'Jour férié Holiday Férié' : '',
        inMethod === 'qrcode' || outMethod === 'qrcode' ? 'QR Code scanner scan' : '',
        inMethod === 'facial' || outMethod === 'facial' ? 'Reconnaissance faciale visage face' : '',
        inMethod === 'manual' || outMethod === 'manual' ? 'Manuel manual' : '',
      ].join(' '));

      const matchesSearch =
        !normalizedSearch || searchableText.includes(normalizedSearch);

      const matchesStatus =
        statusFilter === 'all' || status === statusFilter;

      const matchesDate =
        !validDate || (validDate >= periodStart && validDate <= periodEnd);

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [groupedItems, search, statusFilter, selectedDate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, selectedDate]);

  // PAGINATION
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    const startIndex = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const firstResult =
    filteredItems.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;

  const lastResult = Math.min(safePage * PAGE_SIZE, filteredItems.length);

  // CALENDAR LOGIC
  const calendarDays = useMemo(() => {
    const offset =
      (new Date(calendarYear, calendarMonth, 1).getDay() + 6) % 7;
    const count = new Date(calendarYear, calendarMonth + 1, 0).getDate();

    const result: (number | null)[] = [];
    for (let i = 0; i < offset; i++) result.push(null);
    for (let day = 1; day <= count; day++) result.push(day);
    return result;
  }, [calendarMonth, calendarYear]);

  const openCalendar = () => {
    const reference =
      selectedDate && isValidDate(selectedDate)
        ? parseISODate(selectedDate)
        : new Date();

    setDraftDate(selectedDate || '');
    setCalendarMonth(reference!.getMonth());
    setCalendarYear(reference!.getFullYear());
    setCalendarVisible(true);
  };

  const closeCalendar = () => setCalendarVisible(false);

  const changeCalendarMonth = (direction: number) => {
    const next = new Date(calendarYear, calendarMonth + direction, 1);
    setCalendarMonth(next.getMonth());
    setCalendarYear(next.getFullYear());
  };

  const selectCalendarDate = (day: number) => {
    const value = formatDate(new Date(calendarYear, calendarMonth, day));
    setDraftDate(value);
    setSelectedDate(value);
    setCalendarVisible(false);
  };

  const selectCalendarToday = () => {
    const t = today();
    setDraftDate(t);
    setSelectedDate(t);
    setCalendarVisible(false);
  };

  const resetCalendar = () => {
    setDraftDate('');
    setSelectedDate('');
    setCalendarVisible(false);
  };

  const clearSelectedDate = () => {
    setDraftDate('');
    setSelectedDate('');
    setCurrentPage(1);
  };

  // DELETE
  const handleDelete = (row: HistoryItem) => {
    setSelectedItem(row);
    setDeleteVisible(true);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteVisible(false);
    setSelectedItem(null);
  };

  const confirmDelete = async () => {
    if (!selectedItem || deleting) return;

    try {
      setDeleting(true);

      const ids = selectedItem._groupedIds?.length
        ? selectedItem._groupedIds
        : [selectedItem.id];

      for (const id of ids) {
        await deleteAttendance(id);
      }

      const deletedIds = new Set(ids);

      setItems(prev => prev.filter(item => !deletedIds.has(item.id)));

      setDeleteVisible(false);
      setSelectedItem(null);

      showMessage(
        'Suppression réussie',
        selectedItem.status === 'leave' && ids.length > 1
          ? 'La période de congé a été supprimée avec succès.'
          : 'Le pointage a été supprimé avec succès.',
        'success',
      );
    } catch (error) {
      console.error('[HISTORY] delete error:', error);
      setDeleteVisible(false);

      showMessage(
        'Erreur',
        'La suppression a échoué. Actualisez la liste pour vérifier les données.',
        'error',
      );

      await loadData();
    } finally {
      setDeleting(false);
    }
  };

  // RENDER STATUS FILTERS
  const renderStatusFilters = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.statusFiltersContent}
    >
      {STATUS_OPTIONS.map(option => {
        const active = statusFilter === option.key;
        const count = statusCounts[option.key as keyof typeof statusCounts];

        return (
          <TouchableOpacity
            key={option.key}
            style={[
              s.statusFilterChip,
              active && s.statusFilterChipActive,
            ]}
            onPress={() => {
              setStatusFilter(option.key);
              setCurrentPage(1);
            }}
            activeOpacity={0.8}
          >
            <Text
              style={[
                s.statusFilterText,
                active && s.statusFilterTextActive,
              ]}
            >
              {option.label}
            </Text>

            <View style={[s.statusCount, active && s.statusCountActive]}>
              <Text
                style={[
                  s.statusCountText,
                  active && s.statusCountTextActive,
                ]}
              >
                {count}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  // RENDER ATTENDANCE CARD
  const renderItem = ({ item }: { item: HistoryItem }) => {
    const hasCheckIn = !!item.check_in;
    const hasCheckOut = !!item.check_out;

    const employeeName =
      `${item.first_name ?? ''} ${item.last_name ?? ''}`.trim() ||
      'Employé supprimé';

    const initials = employeeName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('');

    const statusStyle = getStatusColors(item.status, isDark);

    const isSpecialStatus =
      item.status === 'absent' ||
      item.status === 'leave' ||
      item.status === 'holiday';

    const isGroupedLeave =
      item.status === 'leave' && (item._groupedIds?.length ?? 0) > 1;

    const methodLabel = getItemMethodLabel(item);

    return (
      <View style={s.card}>
        <View style={s.cardHeader}>
          {item.photo_uri ? (
            <Image
              source={{ uri: item.photo_uri }}
              style={s.avatar}
              resizeMode="cover"
            />
          ) : (
            <View style={s.avatar}>
              <Text style={s.avatarInitial}>{initials || 'E'}</Text>
            </View>
          )}

          <View style={s.employeeInfo}>
            <Text style={s.name} numberOfLines={1}>
              {employeeName}
            </Text>

            <Text style={s.code}>{item.employee_code ?? '—'}</Text>
          </View>

          <TouchableOpacity
            style={s.deleteBtn}
            onPress={() => handleDelete(item)}
            activeOpacity={0.8}
          >
            <Feather name="trash-2" size={17} color={C.red} />
          </TouchableOpacity>
        </View>

        <View style={s.divider} />

        <View style={s.statusRow}>
          <View
            style={[
              s.statusBadge,
              { backgroundColor: statusStyle.background },
            ]}
          >
            <Text style={[s.statusBadgeText, { color: statusStyle.text }]}>
              {getStatusLabel(item.status)}
            </Text>
          </View>
        </View>

        <View style={s.divider} />

        {isSpecialStatus ? (
          <View style={s.row}>
            <View style={s.col}>
              <Text style={s.dateText}>
                {item.status === 'leave'
                  ? 'Type : Congé'
                  : item.status === 'absent'
                    ? 'Type : Absence'
                    : 'Type : Jour férié'}
              </Text>
            </View>

            <View style={s.col}>
              <Text style={[s.dateText, { textAlign: 'right' }]}>
                {item.status === 'leave'
                  ? isGroupedLeave
                    ? `${item._groupedIds?.length} jours de congé`
                    : 'Journée de congé'
                  : item.status === 'absent'
                    ? 'Non présent'
                    : 'Jour non travaillé'}
              </Text>
            </View>
          </View>
        ) : (
          <View style={s.row}>
            <View style={s.col}>
              <View
                style={[
                  s.badge,
                  hasCheckIn ? s.badgeGreen : s.badgeGray,
                ]}
              >
                <Text
                  style={[
                    s.badgeText,
                    { color: hasCheckIn ? C.green : C.sub },
                  ]}
                >
                  ENTRÉE
                </Text>
              </View>

              <Text style={s.time}>{item.check_in || '--:--'}</Text>
            </View>

            <View style={s.col}>
              <View
                style={[
                  s.badge,
                  hasCheckOut ? s.badgeYellow : s.badgeGray,
                ]}
              >
                <Text
                  style={[
                    s.badgeText,
                    { color: hasCheckOut ? '#B58A00' : C.sub },
                  ]}
                >
                  SORTIE
                </Text>
              </View>

              <Text style={s.time}>{item.check_out || '--:--'}</Text>
            </View>
          </View>
        )}

        <View style={s.divider} />

        <View style={s.footer}>
          <Text style={s.dateText}>
            {item.status === 'leave'
              ? getItemDateLabel(item)
              : formatDisplayDate(String(item.attendance_date ?? ''))}
          </Text>

          {methodLabel ? (
            <>
              <View style={s.dot} />
              <Text style={s.dateText} numberOfLines={1}>
                {methodLabel}
              </Text>
            </>
          ) : null}
        </View>
      </View>
    );
  };

  // RENDER PAGINATION
  const renderPagination = () => {
    if (filteredItems.length <= PAGE_SIZE) return null;

    return (
      <View style={s.pagination}>
        <Text style={s.paginationInfo}>
          {firstResult}–{lastResult} sur {filteredItems.length}
        </Text>

        <View style={s.paginationControls}>
          <TouchableOpacity
            style={[s.pageArrow, safePage === 1 && s.pageDisabled]}
            disabled={safePage === 1}
            onPress={() => setCurrentPage(prev => Math.max(1, prev - 1))}
          >
            <Feather
              name="chevron-left"
              size={19}
              color={safePage === 1 ? C.sub : C.text}
            />
          </TouchableOpacity>

          <View style={s.pageNumber}>
            <Text style={s.pageNumberText}>
              {safePage} / {totalPages}
            </Text>
          </View>

          <TouchableOpacity
            style={[s.pageArrow, safePage === totalPages && s.pageDisabled]}
            disabled={safePage === totalPages}
            onPress={() =>
              setCurrentPage(prev => Math.min(totalPages, prev + 1))
            }
          >
            <Feather
              name="chevron-right"
              size={19}
              color={safePage === totalPages ? C.sub : C.text}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // RENDER CALENDAR MODAL
  const renderCalendarModal = () => {
    const now = today();
    const selectedDay =
      selectedDate && isValidDate(selectedDate) ? selectedDate : '';

    return (
      <Modal
        visible={calendarVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeCalendar}
      >
        <View style={s.calendarOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeCalendar}
          />

          <View style={s.calendarModal}>
            <View style={s.calendarHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.calendarEyebrow}>DATE PERSONNALISÉE</Text>
                <Text style={s.calendarTitle}>Choisir une date</Text>
              </View>

              <Pressable onPress={closeCalendar} style={s.calendarCloseButton}>
                <Ionicons name="close" size={22} color={C.text} />
              </Pressable>
            </View>

            <View style={s.calendarSelectedDate}>
              <Ionicons name="calendar-outline" size={18} color={C.primary} />
              <Text style={s.calendarSelectedDateText}>
                {selectedDay
                  ? formatDisplayDate(selectedDay)
                  : draftDate
                    ? formatDisplayDate(draftDate)
                    : 'Aucune date sélectionnée'}
              </Text>
            </View>

            <View style={s.calendarMonthNavigation}>
              <Pressable
                onPress={() => changeCalendarMonth(-1)}
                style={s.calendarMonthArrow}
              >
                <Ionicons name="chevron-back" size={21} color={C.text} />
              </Pressable>

              <Text style={s.calendarMonthTitle}>
                {MONTHS[calendarMonth]} {calendarYear}
              </Text>

              <Pressable
                onPress={() => changeCalendarMonth(1)}
                style={s.calendarMonthArrow}
              >
                <Ionicons name="chevron-forward" size={21} color={C.text} />
              </Pressable>
            </View>

            <View style={s.calendarWeekDays}>
              {WEEK_DAYS.map(day => (
                <View key={day} style={s.calendarWeekDayCell}>
                  <Text style={s.calendarWeekDayText}>{day}</Text>
                </View>
              ))}
            </View>

            <View style={s.calendarGrid}>
              {calendarDays.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={s.calendarDay} />;
                }

                const value = formatDate(
                  new Date(calendarYear, calendarMonth, day),
                );
                const selected = value === selectedDay;
                const isToday = value === now;

                return (
                  <Pressable
                    key={value}
                    onPress={() => selectCalendarDate(day)}
                    style={[
                      s.calendarDay,
                      selected && s.calendarDaySelected,
                      isToday && !selected && s.calendarDayToday,
                    ]}
                  >
                    <Text
                      style={[
                        s.calendarDayText,
                        selected && s.calendarDayTextSelected,
                        isToday && !selected && s.calendarDayTextToday,
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={s.calendarFooter}>
              <Pressable onPress={resetCalendar} style={s.calendarResetButton}>
                <Text style={s.calendarResetText}>Réinitialiser</Text>
              </Pressable>

              <Pressable
                onPress={selectCalendarToday}
                style={s.calendarTodayButton}
              >
                <Text style={s.calendarTodayText}>Aujourd&apos;hui</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // RENDER DELETE MODAL
  const renderDeleteModal = () => {
    const employeeName = selectedItem
      ? `${selectedItem.first_name ?? ''} ${selectedItem.last_name ?? ''}`.trim()
      : 'Employé';

    const isLeavePeriod =
      selectedItem?.status === 'leave' &&
      (selectedItem._groupedIds?.length ?? 0) > 1;

    return (
      <Modal
        visible={deleteVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeDeleteModal}
      >
        <View style={s.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeDeleteModal}
          />

          <View style={s.modalContent}>
            <View style={[s.modalHeader, s.modalHeaderDelete]}>
              <View style={[s.modalIcon, s.modalIconDelete]}>
                <Feather name="trash-2" size={23} color={C.red} />
              </View>

              <TouchableOpacity
                onPress={closeDeleteModal}
                style={[s.modalClose, s.modalCloseAbsolute]}
                disabled={deleting}
              >
                <Feather name="x" size={19} color={C.sub} />
              </TouchableOpacity>
            </View>

            <Text style={[s.modalTitle, s.modalTitleCentered]}>
              {isLeavePeriod
                ? 'Supprimer cette période de congé ?'
                : 'Supprimer ce pointage ?'}
            </Text>

            <Text style={[s.modalSubtitle, s.modalSubtitleCentered]}>
              {employeeName}
              {'\n'}
              {selectedItem?.status === 'leave'
                ? `Période : ${selectedItem ? getItemDateLabel(selectedItem) : '—'}`
                : `Date : ${selectedItem?.attendance_date ?? '—'}`}
              {isLeavePeriod
                ? `\n${selectedItem?._groupedIds?.length} journées seront supprimées.`
                : ''}
              {'\n\n'}
              Cette action est irréversible.
            </Text>

            <View style={s.modalButtons}>
              <TouchableOpacity
                style={s.cancelButton}
                onPress={closeDeleteModal}
                disabled={deleting}
              >
                <Text style={s.cancelButtonText}>Annuler</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.deleteConfirmButton}
                onPress={confirmDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={s.deleteConfirmText}>Supprimer</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // RENDER ATTENDANCE SUCCESS MODAL (QR CODE & FACIAL)
  const renderSuccessModal = () => (
    <Modal
      visible={successModal.visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={closeSuccessModal}
    >
      <View style={s.modalOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={closeSuccessModal}
        />

        <View style={s.successModalCard}>
          {successModal.photoUri ? (
            <Image
              source={{ uri: successModal.photoUri }}
              style={s.successModalPhoto}
              resizeMode="cover"
            />
          ) : (
            <View style={s.successModalAvatarFallback}>
              <Text style={s.successModalAvatarText}>
                {getInitials(successModal.employeeName)}
              </Text>
            </View>
          )}

          <View style={s.successModalBadge}>
            <Ionicons name="checkmark-circle" size={16} color={C.green} />
            <Text style={s.successModalBadgeText}>
              {successModal.action === 'check_in'
                ? 'Arrivée validée'
                : 'Départ validé'}
            </Text>
          </View>

          <Text style={s.successModalTitle}>
            {successModal.action === 'check_in'
              ? 'Pointage d’entrée réussi'
              : 'Pointage de sortie réussi'}
          </Text>

          <Text style={s.successModalName}>
            {successModal.employeeName || 'Employé'}
          </Text>

          <Text style={s.successModalMessage}>
            {successModal.message}
          </Text>

          <Text style={s.successModalMeta}>
            Méthode :{' '}
            {successModal.source === 'facial'
              ? 'Reconnaissance faciale'
              : 'QR Code'}
          </Text>

          <Text style={s.successModalMeta}>
            Code employé : {successModal.employeeCode || '—'}
          </Text>

          <Text style={s.successModalMeta}>
            Type :{' '}
            {successModal.action === 'check_in'
              ? 'Entrée (Check-in)'
              : 'Sortie (Check-out)'}
          </Text>

          <Text style={s.successModalMeta}>
            Heure : {successModal.time}
          </Text>

          {successModal.source === 'facial' && successModal.confidence ? (
            <Text style={s.successModalMeta}>
              Correspondance : {successModal.confidence}
            </Text>
          ) : null}

          <TouchableOpacity
            style={s.successModalButton}
            onPress={closeSuccessModal}
            activeOpacity={0.85}
          >
            <Text style={s.successModalButtonText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  // RENDER MESSAGE MODAL
  const renderMessageModal = () => {
    const iconName: keyof typeof Feather.glyphMap =
      messageType === 'success'
        ? 'check-circle'
        : messageType === 'error'
          ? 'alert-circle'
          : 'info';

    const iconColor =
      messageType === 'success'
        ? C.green
        : messageType === 'error'
          ? C.red
          : C.primary;

    const iconStyle =
      messageType === 'success'
        ? s.messageIconSuccess
        : messageType === 'error'
          ? s.messageIconError
          : s.messageIconInfo;

    return (
      <Modal
        visible={messageVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeMessage}
      >
        <View style={s.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeMessage}
          />

          <View style={s.modalContent}>
            <View style={s.modalHeader}>
              <View style={[s.modalIcon, iconStyle]}>
                <Feather name={iconName} size={24} color={iconColor} />
              </View>

              <TouchableOpacity onPress={closeMessage} style={s.modalClose}>
                <Feather name="x" size={19} color={C.sub} />
              </TouchableOpacity>
            </View>

            <Text style={s.modalTitle}>{messageTitle}</Text>
            <Text style={s.modalSubtitle}>{messageText}</Text>

            <TouchableOpacity
              style={s.messageButton}
              onPress={closeMessage}
              activeOpacity={0.8}
            >
              <Text style={s.messageButtonText}>Compris</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  // MAIN UI
  const hasActiveDate = !!selectedDate;

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.bg}
        translucent={true}
      />

      {/* HEADER */}
      <View style={[s.header, { paddingTop: Math.max(insets.top, 0) + 8 }]}>
        <Text style={s.title}>Historique</Text>
        <Text style={s.subtitle}>
          Historique des présences et des absences
        </Text>
      </View>

      {/* FILTERS */}
      <View style={s.filterContainer}>
        <View style={s.searchBox}>
          <Feather name="search" size={18} color={C.sub} />

          <TextInput
            style={s.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Rechercher un employé, code..."
            placeholderTextColor={C.sub}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />

          {search.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearch('')}
              style={s.clearSearch}
            >
              <Feather name="x-circle" size={17} color={C.sub} />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={openCalendar}
            style={[
              s.searchCalendarButton,
              hasActiveDate && s.searchCalendarButtonActive,
            ]}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Choisir une date avec le calendrier"
          >
            <Ionicons
              name="calendar-outline"
              size={20}
              color={hasActiveDate ? C.primary : C.sub}
            />
          </TouchableOpacity>
        </View>

        {hasActiveDate && (
          <View style={s.activePeriodRow}>
            <View style={s.activePeriodLeft}>
              <Ionicons name="calendar" size={14} color={C.primary} />
              <Text style={s.activePeriodText}>
                Date : {formatDisplayDate(selectedDate)}
              </Text>
            </View>

            <TouchableOpacity
              onPress={clearSelectedDate}
              style={s.activePeriodClear}
            >
              <Feather name="x" size={15} color={C.sub} />
            </TouchableOpacity>
          </View>
        )}

        <View style={s.filterHeading}>
          <Text style={s.filterTitle}>Filtrer par statut</Text>

          {(search.length > 0 || hasActiveDate || statusFilter !== 'all') && (
            <TouchableOpacity onPress={clearFilters} activeOpacity={0.7}>
              <Text style={s.resetText}>Réinitialiser</Text>
            </TouchableOpacity>
          )}
        </View>

        {renderStatusFilters()}

        <View style={s.resultRow}>
          <Text style={s.resultText}>Résultats filtrés</Text>

          <View style={s.resultBadge}>
            <Text style={s.resultBadgeText}>{filteredItems.length}</Text>
          </View>
        </View>
      </View>

      {/* CONTENT */}
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={C.primary} />
          <Text style={s.loadingText}>Chargement…</Text>
        </View>
      ) : (
        <FlatList
          data={paginatedItems}
          keyExtractor={item =>
            item.status === 'leave'
              ? `leave-${getEmployeeKey(item)}-${getItemDateStart(item)}`
              : String(item.id)
          }
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            s.listContent,
            paginatedItems.length === 0 && s.emptyListContent,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={C.primary}
            />
          }
          ListEmptyComponent={
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <Feather name="clipboard" size={27} color={C.sub} />
              </View>

              <Text style={s.emptyTitle}>
                {items.length === 0 ? 'Aucun pointage' : 'Aucun résultat'}
              </Text>

              <Text style={s.emptySub}>
                {items.length === 0
                  ? "L'historique apparaîtra ici après le premier pointage ou l'enregistrement d'une absence, d'un congé ou d'un jour férié."
                  : 'Aucun enregistrement ne correspond à votre recherche, votre statut ou cette période.'}
              </Text>

              {(search.length > 0 ||
                hasActiveDate ||
                statusFilter !== 'all') && (
                <TouchableOpacity
                  style={s.emptyResetButton}
                  onPress={clearFilters}
                  activeOpacity={0.8}
                >
                  <Text style={s.emptyResetText}>Effacer les filtres</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          ListFooterComponent={renderPagination}
        />
      )}

      {renderCalendarModal()}
      {renderDeleteModal()}
      {renderSuccessModal()}
      {renderMessageModal()}
    </SafeAreaView>
  );
}