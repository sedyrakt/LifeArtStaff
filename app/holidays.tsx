/**
 * LIFE'S ART STAFF
 * PUBLIC HOLIDAYS SCREEN
 *
 * File: app/holidays.tsx
 *
 * FEATURES:
 * - Apply holiday to ALL active employees or a SPECIFIC employee
 * - Employee selector modal with search (name, code, position)
 * - Interactive calendar modal for holiday date
 * - Duplicate date check using getTodayAttendanceForEmployee
 * - Offline SQLite attendance upsert using upsertSpecialAttendance (status: 'holiday', method: 'manual')
 * - Custom popup alerts & confirmations
 * - Redirect to /(tabs)/history after saving
 * - Light / Dark Theme + Android Safe Area
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Modal,
  ActivityIndicator,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../contexts/ThemeContext';

import { getActiveEmployees } from '../database/employees';
import {
  getTodayAttendanceForEmployee,
  upsertSpecialAttendance,
} from '../database/attendance';

import type { Employee } from '../models/Employee';

// ======================================================
// CONSTANTS
// ======================================================

const MONTHS = [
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

// ======================================================
// TYPES
// ======================================================

type ScopeMode = 'all' | 'single';

type PopupType = 'success' | 'error' | 'warning' | 'info' | 'confirm';

type PopupState = {
  visible: boolean;
  type: PopupType;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  showCancel: boolean;
  onConfirm?: () => void | Promise<void>;
};

// ======================================================
// HELPERS
// ======================================================

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const isValidDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && getLocalDate(date) === value;
};

const formatDisplayDate = (value: string) => {
  if (!value) return '';
  const parts = value.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
};

const getEmployeeFullName = (emp: Employee) =>
  `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || 'Employé';

// ======================================================
// STYLES
// ======================================================

const createStyles = (C: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },

    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 60,
    },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 20,
      paddingTop: 4,
    },

    headerButton: {
      width: 46,
      height: 46,
      borderRadius: 14,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    headerCenter: {
      flex: 1,
      alignItems: 'center',
      marginHorizontal: 8,
    },

    headerTitle: {
      fontSize: 17,
      fontWeight: '900',
      color: C.text,
    },

    headerSubtitle: {
      fontSize: 11,
      fontWeight: '600',
      color: C.secondary,
      marginTop: 2,
    },

    card: {
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 18,
      borderWidth: 1,
      borderColor: C.border,
      marginBottom: 18,
    },

    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 12,
    },

    sectionIconBox: {
      width: 30,
      height: 30,
      borderRadius: 9,
      backgroundColor: C.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    sectionHeading: {
      fontSize: 14.5,
      fontWeight: '900',
      color: C.text,
    },

    scopeRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 12,
    },

    scopeChip: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 46,
      borderRadius: 13,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 10,
    },

    scopeChipActive: {
      backgroundColor: C.primarySoft,
      borderColor: C.primary,
    },

    scopeChipText: {
      fontSize: 12.5,
      fontWeight: '800',
      color: C.text,
    },

    employeeSelectorBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 60,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 15,
      backgroundColor: C.input,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },

    employeeNameText: {
      fontSize: 15,
      fontWeight: '800',
      color: C.text,
    },

    employeeMetaText: {
      fontSize: 12,
      color: C.secondary,
      marginTop: 2,
    },

    placeholderText: {
      fontSize: 14,
      fontWeight: '600',
      color: C.muted,
    },

    modalLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: C.text,
      marginBottom: 7,
      marginTop: 14,
    },

    dateFieldButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 56,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 13,
      backgroundColor: C.input,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },

    dateFieldIconBox: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: C.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    dateFieldLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: C.secondary,
      marginBottom: 2,
    },

    dateFieldValue: {
      fontSize: 15,
      fontWeight: '900',
      color: C.text,
    },

    modalInput: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 12,
      paddingHorizontal: 13,
      color: C.text,
      backgroundColor: C.input,
      fontSize: 14,
    },

    saveButton: {
      minHeight: 54,
      borderRadius: 16,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 9,
      marginTop: 6,
    },

    saveButtonText: {
      fontSize: 15,
      fontWeight: '900',
      color: '#171717',
    },

    // EMPLOYEE PICKER MODAL

    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.68)',
      justifyContent: 'center',
      padding: 20,
    },

    modalCard: {
      backgroundColor: C.card,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: C.border,
      maxHeight: '86%',
    },

    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },

    modalTitle: {
      fontSize: 18,
      fontWeight: '900',
      color: C.text,
    },

    modalCloseButton: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },

    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: C.input,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 13,
      paddingHorizontal: 12,
      minHeight: 46,
      marginBottom: 12,
    },

    searchInput: {
      flex: 1,
      color: C.text,
      fontSize: 14,
      paddingVertical: 8,
    },

    employeeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 13,
      borderRadius: 14,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      marginBottom: 9,
    },

    employeeRowSelected: {
      borderColor: C.primary,
      backgroundColor: C.primarySoft,
    },

    employeeRowName: {
      fontSize: 14.5,
      fontWeight: '800',
      color: C.text,
    },

    employeeRowMeta: {
      fontSize: 12,
      color: C.secondary,
      marginTop: 2,
    },

    emptyText: {
      textAlign: 'center',
      color: C.secondary,
      fontSize: 13,
      paddingVertical: 20,
    },

    // CALENDAR

    calendarOverlay: {
      flex: 1,
      backgroundColor: C.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 18,
    },

    calendarModal: {
      width: '100%',
      maxWidth: 410,
      backgroundColor: C.card,
      borderRadius: 24,
      padding: 18,
      borderWidth: 1,
      borderColor: C.border,
      elevation: 15,
    },

    calendarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 15,
    },

    calendarEyebrow: {
      fontSize: 10,
      fontWeight: '900',
      color: C.primaryDark,
      letterSpacing: 1,
      marginBottom: 5,
    },

    calendarTitle: {
      fontSize: 19,
      fontWeight: '900',
      color: C.text,
    },

    calendarCloseButton: {
      width: 37,
      height: 37,
      borderRadius: 11,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 10,
    },

    calendarSelectedDate: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: C.primary,
      backgroundColor: C.primarySoft,
      marginBottom: 16,
    },

    calendarSelectedDateText: {
      color: C.text,
      fontSize: 13,
      fontWeight: '900',
    },

    calendarMonthNavigation: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 13,
    },

    calendarMonthArrow: {
      width: 37,
      height: 37,
      borderRadius: 10,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarMonthTitle: {
      fontSize: 15,
      fontWeight: '900',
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
      fontSize: 10,
      fontWeight: '900',
      color: C.secondary,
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
      borderRadius: 11,
    },

    calendarDaySelected: {
      backgroundColor: C.primary,
    },

    calendarDayToday: {
      borderWidth: 1.5,
      borderColor: C.primary,
    },

    calendarDayText: {
      fontSize: 13,
      fontWeight: '600',
      color: C.text,
    },

    calendarDayTextSelected: {
      color: '#171717',
      fontWeight: '900',
    },

    calendarDayTextToday: {
      color: C.primaryDark,
      fontWeight: '900',
    },

    calendarFooter: {
      flexDirection: 'row',
      gap: 9,
      marginTop: 15,
    },

    calendarResetButton: {
      flex: 1,
      height: 44,
      borderRadius: 11,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarResetText: {
      fontSize: 12,
      fontWeight: '900',
      color: C.secondary,
    },

    calendarTodayButton: {
      flex: 1,
      height: 44,
      borderRadius: 11,
      backgroundColor: C.primarySoft,
      borderWidth: 1,
      borderColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    calendarTodayText: {
      fontSize: 12,
      fontWeight: '900',
      color: C.primaryDark,
    },

    // POPUP

    popupOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.68)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },

    popupCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: C.card,
      borderRadius: 24,
      padding: 24,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      elevation: 20,
    },

    popupIconBox: {
      width: 66,
      height: 66,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 17,
    },

    popupTitle: {
      fontSize: 18,
      fontWeight: '900',
      color: C.text,
      textAlign: 'center',
      marginBottom: 9,
    },

    popupMessage: {
      fontSize: 13,
      lineHeight: 21,
      color: C.secondary,
      textAlign: 'center',
      marginBottom: 23,
    },

    popupButtons: {
      flexDirection: 'row',
      width: '100%',
      gap: 10,
    },

    popupCancelButton: {
      flex: 1,
      height: 48,
      borderRadius: 13,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    popupConfirmButton: {
      flex: 1,
      height: 48,
      borderRadius: 13,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    popupCancelText: {
      fontSize: 13,
      fontWeight: '900',
      color: C.text,
    },

    popupConfirmText: {
      fontSize: 13,
      fontWeight: '900',
      color: '#171717',
    },
  });

// ======================================================
// SCREEN
// ======================================================

export default function HolidaysScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useTheme();

  const C = useMemo(
    () => ({
      primary: colors.primary,
      primaryDark: colors.primaryDark,
      primarySoft: isDark ? '#332B13' : '#FEF6DC',
      background: isDark ? '#000000' : '#F6F7F9',
      card: isDark ? '#111111' : '#FFFFFF',
      surface: isDark ? '#1A1A1A' : '#F1F2F4',
      text: isDark ? '#FFFFFF' : '#171A21',
      secondary: isDark ? '#B3B3B3' : '#697386',
      muted: isDark ? '#888888' : '#9AA2AF',
      border: isDark ? '#292929' : '#EAECF0',
      input: isDark ? '#111111' : '#FFFFFF',
      overlay: isDark ? 'rgba(0,0,0,0.78)' : 'rgba(0,0,0,0.45)',
    }),
    [isDark, colors],
  );

  const styles = useMemo(() => createStyles(C), [C]);

  // EMPLOYEES & SCOPE
  const [scope, setScope] = useState<ScopeMode>('all');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [employeeModalVisible, setEmployeeModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // HOLIDAY FORM
  const [holidayDate, setHolidayDate] = useState(getLocalDate());
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  // CALENDAR
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date().getMonth());
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());

  // POPUP
  const [popup, setPopup] = useState<PopupState>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
    confirmText: 'OK',
    cancelText: 'Annuler',
    showCancel: false,
  });

  const showPopup = (
    type: PopupType,
    title: string,
    message: string,
    options?: {
      confirmText?: string;
      cancelText?: string;
      showCancel?: boolean;
      onConfirm?: () => void | Promise<void>;
    },
  ) => {
    setPopup({
      visible: true,
      type,
      title,
      message,
      confirmText: options?.confirmText || 'OK',
      cancelText: options?.cancelText || 'Annuler',
      showCancel: options?.showCancel || false,
      onConfirm: options?.onConfirm,
    });
  };

  const closePopup = () => {
    setPopup(prev => ({ ...prev, visible: false, onConfirm: undefined }));
  };

  const handlePopupConfirm = async () => {
    const cb = popup.onConfirm;
    closePopup();
    if (cb) await cb();
  };

  const popupAppearance = {
    success: {
      icon: 'checkmark-circle' as const,
      color: '#16A34A',
      background: isDark ? '#123B2B' : '#E8F7EF',
    },
    error: {
      icon: 'close-circle' as const,
      color: '#DC2626',
      background: isDark ? '#3A1717' : '#FDECEC',
    },
    warning: {
      icon: 'alert-circle' as const,
      color: '#D97706',
      background: isDark ? '#3B2B12' : '#FFF4DB',
    },
    info: {
      icon: 'information-circle' as const,
      color: '#3676C8',
      background: isDark ? '#142A43' : '#EAF2FC',
    },
    confirm: {
      icon: 'help-circle' as const,
      color: C.primaryDark,
      background: C.primarySoft,
    },
  };

  const loadEmployees = useCallback(async () => {
    try {
      setLoadingEmployees(true);
      const list = await getActiveEmployees();
      setEmployees(list);
      if (list.length > 0 && !selectedEmployee) {
        setSelectedEmployee(list[0]);
      }
    } catch (error) {
      console.error('[HOLIDAYS] LOAD EMPLOYEES ERROR:', error);
      showPopup('error', 'Erreur', 'Impossible de charger la liste des employés.');
    } finally {
      setLoadingEmployees(false);
    }
  }, [selectedEmployee]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(emp => {
      const fullName = getEmployeeFullName(emp).toLowerCase();
      const code = (emp.employee_code || '').toLowerCase();
      const pos = (emp.position || '').toLowerCase();
      return fullName.includes(q) || code.includes(q) || pos.includes(q);
    });
  }, [employees, searchQuery]);

  // CALENDAR DAYS
  const calendarDays = useMemo(() => {
    const offset = (new Date(calendarYear, calendarMonth, 1).getDay() + 6) % 7;
    const count = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const result: (number | null)[] = [];

    for (let i = 0; i < offset; i++) result.push(null);
    for (let day = 1; day <= count; day++) result.push(day);

    return result;
  }, [calendarMonth, calendarYear]);

  const openCalendar = () => {
    const reference = isValidDate(holidayDate)
      ? new Date(`${holidayDate}T00:00:00`)
      : new Date();
    setCalendarMonth(reference.getMonth());
    setCalendarYear(reference.getFullYear());
    setCalendarVisible(true);
  };

  const closeCalendar = () => setCalendarVisible(false);

  const changeCalendarMonth = (direction: number) => {
    const next = new Date(calendarYear, calendarMonth + direction, 1);
    setCalendarMonth(next.getMonth());
    setCalendarYear(next.getFullYear());
  };

  const selectCalendarDate = (day: number) => {
    setHolidayDate(getLocalDate(new Date(calendarYear, calendarMonth, day)));
    setCalendarVisible(false);
  };

  const selectCalendarToday = () => {
    setHolidayDate(getLocalDate());
    setCalendarVisible(false);
  };

  const handleSaveHoliday = async () => {
    if (saving) return;

    if (!isValidDate(holidayDate)) {
      showPopup('warning', 'Date invalide', 'Veuillez sélectionner la date du jour férié.');
      return;
    }

    if (!label.trim()) {
      showPopup(
        'warning',
        'Information manquante',
        'Veuillez saisir le nom du jour férié ou le motif.',
      );
      return;
    }

    const targets =
      scope === 'all' ? employees : selectedEmployee ? [selectedEmployee] : [];

    if (targets.length === 0) {
      showPopup(
        'warning',
        'Employé requis',
        scope === 'all'
          ? 'Aucun employé actif trouvé.'
          : 'Veuillez sélectionner un employé.',
      );
      return;
    }

    try {
      setSaving(true);

      let createdCount = 0;
      let skippedCount = 0;

      for (const emp of targets) {
        const employeeId = Number(emp.id);
        const existing = await getTodayAttendanceForEmployee(employeeId, holidayDate);

        if (existing) {
          skippedCount += 1;
          continue;
        }

        await upsertSpecialAttendance({
          employeeId,
          attendanceDate: holidayDate,
          status: 'holiday',
          checkIn: null,
          checkOut: null,
          method: 'manual',
          notes: label.trim(),
        });
        createdCount += 1;
      }

      if (createdCount === 0) {
        showPopup(
          'warning',
          'Déjà enregistré',
          `Un enregistrement existe déjà pour le ${formatDisplayDate(holidayDate)}. Aucun remplacement n'a été effectué.`,
        );
        return;
      }

      const msg =
        scope === 'all'
          ? `Jour férié enregistré pour ${createdCount} employé(s) le ${formatDisplayDate(holidayDate)}${skippedCount > 0 ? ` (${skippedCount} déjà existant(s) ignoré(s))` : ''}.`
          : `Jour férié enregistré pour ${getEmployeeFullName(targets[0])} le ${formatDisplayDate(holidayDate)}.`;

      showPopup('success', 'Enregistrement réussi', msg, {
        onConfirm: () => {
          router.replace({
            pathname: '/(tabs)/history',
            params: {
              holidaySuccess: '1',
              date: holidayDate,
              scope,
              message: msg,
            },
          } as any);
        },
      });
    } catch (error) {
      console.error('[HOLIDAYS] SAVE ERROR:', error);
      showPopup(
        'error',
        'Erreur',
        error instanceof Error ? error.message : 'Enregistrement du jour férié échoué.',
      );
    } finally {
      setSaving(false);
    }
  };

  const renderCalendarModal = () => {
    const now = getLocalDate();

    return (
      <Modal
        visible={calendarVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeCalendar}
      >
        <View style={styles.calendarOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeCalendar} />

          <View style={styles.calendarModal}>
            <View style={styles.calendarHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.calendarEyebrow}>DATE PERSONNALISÉE</Text>
                <Text style={styles.calendarTitle}>Date du jour férié</Text>
              </View>

              <Pressable onPress={closeCalendar} style={styles.calendarCloseButton}>
                <Ionicons name="close" size={22} color={C.text} />
              </Pressable>
            </View>

            <View style={styles.calendarSelectedDate}>
              <Ionicons name="calendar-outline" size={18} color={C.primaryDark} />
              <Text style={styles.calendarSelectedDateText}>
                {formatDisplayDate(holidayDate)}
              </Text>
            </View>

            <View style={styles.calendarMonthNavigation}>
              <Pressable
                onPress={() => changeCalendarMonth(-1)}
                style={styles.calendarMonthArrow}
              >
                <Ionicons name="chevron-back" size={21} color={C.text} />
              </Pressable>

              <Text style={styles.calendarMonthTitle}>
                {MONTHS[calendarMonth]} {calendarYear}
              </Text>

              <Pressable
                onPress={() => changeCalendarMonth(1)}
                style={styles.calendarMonthArrow}
              >
                <Ionicons name="chevron-forward" size={21} color={C.text} />
              </Pressable>
            </View>

            <View style={styles.calendarWeekDays}>
              {WEEK_DAYS.map(day => (
                <View key={day} style={styles.calendarWeekDayCell}>
                  <Text style={styles.calendarWeekDayText}>{day}</Text>
                </View>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarDays.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={styles.calendarDay} />;
                }

                const value = getLocalDate(new Date(calendarYear, calendarMonth, day));
                const selected = value === holidayDate;
                const isToday = value === now;

                return (
                  <Pressable
                    key={value}
                    onPress={() => selectCalendarDate(day)}
                    style={[
                      styles.calendarDay,
                      selected && styles.calendarDaySelected,
                      isToday && !selected && styles.calendarDayToday,
                    ]}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        selected && styles.calendarDayTextSelected,
                        isToday && !selected && styles.calendarDayTextToday,
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <Pressable onPress={closeCalendar} style={styles.calendarResetButton}>
                <Text style={styles.calendarResetText}>Annuler</Text>
              </Pressable>

              <Pressable onPress={selectCalendarToday} style={styles.calendarTodayButton}>
                <Text style={styles.calendarTodayText}>Aujourd&apos;hui</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderPopupModal = () => {
    const appearance = popupAppearance[popup.type];

    return (
      <Modal
        visible={popup.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closePopup}
      >
        <View style={styles.popupOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={popup.showCancel ? closePopup : undefined}
          />

          <View style={styles.popupCard}>
            <View
              style={[styles.popupIconBox, { backgroundColor: appearance.background }]}
            >
              <Ionicons name={appearance.icon} size={37} color={appearance.color} />
            </View>

            <Text style={styles.popupTitle}>{popup.title}</Text>
            <Text style={styles.popupMessage}>{popup.message}</Text>

            <View style={styles.popupButtons}>
              {popup.showCancel && (
                <Pressable style={styles.popupCancelButton} onPress={closePopup}>
                  <Text style={styles.popupCancelText}>{popup.cancelText}</Text>
                </Pressable>
              )}

              <Pressable style={styles.popupConfirmButton} onPress={handlePopupConfirm}>
                <Text style={styles.popupConfirmText}>{popup.confirmText}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.background}
        translucent={false}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 0) + 12,
            paddingBottom: Math.max(insets.bottom, 0) + 50,
          },
        ]}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <Pressable style={styles.headerButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={C.text} />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Jours fériés</Text>
            <Text style={styles.headerSubtitle}>Déclaration par calendrier</Text>
          </View>

          <View style={{ width: 46 }} />
        </View>

        {/* SCOPE & EMPLOYEE */}
        <View style={styles.card}>
          <View style={styles.sectionRow}>
            <View style={styles.sectionIconBox}>
              <Ionicons name="people-outline" size={16} color={C.primaryDark} />
            </View>
            <Text style={styles.sectionHeading}>Périmètre d&apos;application</Text>
          </View>

          <View style={styles.scopeRow}>
            <Pressable
              style={[styles.scopeChip, scope === 'all' && styles.scopeChipActive]}
              onPress={() => setScope('all')}
              disabled={saving}
            >
              <Ionicons
                name="people"
                size={16}
                color={scope === 'all' ? C.primaryDark : C.secondary}
              />
              <Text style={styles.scopeChipText}>Tous ({employees.length})</Text>
            </Pressable>

            <Pressable
              style={[styles.scopeChip, scope === 'single' && styles.scopeChipActive]}
              onPress={() => setScope('single')}
              disabled={saving}
            >
              <Ionicons
                name="person"
                size={16}
                color={scope === 'single' ? C.primaryDark : C.secondary}
              />
              <Text style={styles.scopeChipText}>Un employé</Text>
            </Pressable>
          </View>

          {scope === 'single' && (
            <Pressable
              style={styles.employeeSelectorBtn}
              onPress={() => setEmployeeModalVisible(true)}
              disabled={loadingEmployees || saving}
            >
              <Ionicons name="person-circle-outline" size={26} color={C.primaryDark} />

              <View style={{ flex: 1 }}>
                {loadingEmployees ? (
                  <Text style={styles.placeholderText}>Chargement...</Text>
                ) : selectedEmployee ? (
                  <>
                    <Text style={styles.employeeNameText}>
                      {getEmployeeFullName(selectedEmployee)}
                    </Text>
                    <Text style={styles.employeeMetaText}>
                      {selectedEmployee.employee_code || 'N/A'}
                      {selectedEmployee.position ? ` · ${selectedEmployee.position}` : ''}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.placeholderText}>Sélectionner un employé</Text>
                )}
              </View>

              <Ionicons name="chevron-down" size={20} color={C.secondary} />
            </Pressable>
          )}
        </View>

        {/* CALENDAR DATE & LABEL */}
        <View style={styles.card}>
          <View style={styles.sectionRow}>
            <View style={styles.sectionIconBox}>
              <Ionicons name="sparkles-outline" size={16} color={C.primaryDark} />
            </View>
            <Text style={styles.sectionHeading}>Détails du jour férié</Text>
          </View>

          <Text style={styles.modalLabel}>Date du jour férié</Text>
          <Pressable
            style={styles.dateFieldButton}
            onPress={openCalendar}
            disabled={saving}
          >
            <View style={styles.dateFieldIconBox}>
              <Ionicons name="calendar-outline" size={19} color={C.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dateFieldLabel}>Date du jour férié</Text>
              <Text style={styles.dateFieldValue}>{formatDisplayDate(holidayDate)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.secondary} />
          </Pressable>

          <Text style={styles.modalLabel}>Nom du jour férié / Motif</Text>
          <TextInput
            style={[
              styles.modalInput,
              { height: 92, textAlignVertical: 'top', paddingTop: 12 },
            ]}
            value={label}
            onChangeText={setLabel}
            placeholder="Ex : Fête nationale, Jour de l'an..."
            placeholderTextColor={C.muted}
            multiline
            maxLength={300}
            editable={!saving}
          />
        </View>

        {/* SAVE */}
        <Pressable
          style={[styles.saveButton, saving && { opacity: 0.65 }]}
          onPress={handleSaveHoliday}
          disabled={saving || loadingEmployees}
        >
          {saving ? (
            <ActivityIndicator color="#171717" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={21} color="#171717" />
              <Text style={styles.saveButtonText}>Enregistrer le jour férié</Text>
            </>
          )}
        </Pressable>
      </ScrollView>

      {/* EMPLOYEE PICKER MODAL */}
      <Modal
        visible={employeeModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setEmployeeModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEmployeeModalVisible(false)}
          />

          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choisir un employé</Text>
              <Pressable
                style={styles.modalCloseButton}
                onPress={() => setEmployeeModalVisible(false)}
              >
                <Ionicons name="close" size={20} color={C.text} />
              </Pressable>
            </View>

            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={18} color={C.secondary} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Rechercher par nom, matricule, poste..."
                placeholderTextColor={C.muted}
              />
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {filteredEmployees.length === 0 ? (
                <Text style={styles.emptyText}>Aucun employé trouvé.</Text>
              ) : (
                filteredEmployees.map(emp => {
                  const isSelected = selectedEmployee?.id === emp.id;
                  return (
                    <Pressable
                      key={emp.id}
                      style={[
                        styles.employeeRow,
                        isSelected && styles.employeeRowSelected,
                      ]}
                      onPress={() => {
                        setSelectedEmployee(emp);
                        setEmployeeModalVisible(false);
                        setSearchQuery('');
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.employeeRowName}>
                          {getEmployeeFullName(emp)}
                        </Text>
                        <Text style={styles.employeeRowMeta}>
                          {emp.employee_code || 'N/A'}
                          {emp.position ? ` · ${emp.position}` : ''}
                        </Text>
                      </View>

                      {isSelected && (
                        <Ionicons
                          name="checkmark-circle"
                          size={22}
                          color={C.primaryDark}
                        />
                      )}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {renderCalendarModal()}
      {renderPopupModal()}
    </KeyboardAvoidingView>
  );
}