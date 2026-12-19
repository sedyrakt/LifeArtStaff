
/**
 * LIFE'S ART STAFF
 * MANUAL ATTENDANCE SCREEN
 *
 * File: app/attendance/manual.tsx
 *
 * FEATURES:
 * - Manual employee attendance
 * - Active employees only
 * - Search by name / employee code / department / position
 * - Visible ENTRÉE / SORTIE action on employee cards
 * - One check-in + one check-out per day
 * - Third attendance rejected by database
 * - Custom confirmation / success / error popup
 * - LIGHT / DARK THEME
 * - SQLITE OFFLINE
 * - FONT SIZE +1PX
 * - PAGINATION: 10 EMPLOYEES PER PAGE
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
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../contexts/ThemeContext';

import { getActiveEmployees } from '../../database/employees';
import type { Employee } from '../../database/employees';

import {
  registerAttendance,
  getTodayAttendanceStatus,
} from '../../database/attendance';

import type { Attendance } from '../../database/attendance';

// ==========================================
// CONSTANTS
// ==========================================

const PAGE_SIZE = 10;

// ==========================================
// TYPES
// ==========================================

type PopupType = 'success' | 'error' | 'info';

type EmployeeStateType =
  | 'not_started'
  | 'checked_in'
  | 'completed';

type PopupState = {
  visible: boolean;
  type: PopupType;
  title: string;
  message: string;
  buttonText: string;
};

// ==========================================
// HELPERS
// ==========================================

function getFullName(employee: Employee): string {
  return `${employee.first_name ?? ''} ${employee.last_name ?? ''}`.trim();
}

function getInitials(employee: Employee): string {
  const first = employee.first_name?.trim()?.charAt(0) ?? '';
  const last = employee.last_name?.trim()?.charAt(0) ?? '';

  return `${first}${last}`.toUpperCase() || '?';
}

function formatCurrentDate(): string {
  return new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatTime(value?: string | null): string {
  if (!value) return '--:--';
  return value.substring(0, 5);
}

// ==========================================
// MAIN SCREEN
// ==========================================

export default function ManualAttendanceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useTheme();

  // ========================================
  // STATE
  // ========================================

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [processingId, setProcessingId] = useState<number | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  const [attendanceStatuses, setAttendanceStatuses] =
    useState<Record<number, Attendance | null>>({});

  const [popup, setPopup] = useState<PopupState>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
    buttonText: 'OK',
  });

  // ========================================
  // THEME
  // ========================================

  const C = useMemo(() => ({
    background: isDark ? '#000000' : '#F5F6FA',
    card: isDark ? '#111111' : '#FFFFFF',
    cardSecondary: isDark ? '#1B1B1B' : '#F8F9FC',
    text: isDark ? '#FFFFFF' : '#202124',
    secondary: isDark ? '#A5A5A5' : '#777E8B',
    border: isDark ? '#292929' : '#E8EAF0',
    primary: colors.primary || '#D9A900',
    yellow: '#F4C542',
    green: '#16A36A',
    red: '#E5484D',
    blue: '#3676C8',
    orange: '#E99A25',
    overlay: 'rgba(0,0,0,0.62)',
  }), [isDark, colors]);

  const styles = useMemo(() => createStyles(C), [C]);

  // ========================================
  // POPUP
  // ========================================

  const showPopup = useCallback((
    type: PopupType,
    title: string,
    message: string,
    buttonText = 'OK',
  ) => {
    setPopup({
      visible: true,
      type,
      title,
      message,
      buttonText,
    });
  }, []);

  const closePopup = useCallback(() => {
    setPopup(previous => ({
      ...previous,
      visible: false,
    }));
  }, []);

  // ========================================
  // LOAD EMPLOYEES + TODAY STATUS
  // ========================================

  const loadEmployees = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }

      const result = await getActiveEmployees();

      setEmployees(result);

      const statusMap: Record<number, Attendance | null> = {};

      await Promise.all(
        result.map(async employee => {
          try {
            statusMap[employee.id] =
              await getTodayAttendanceStatus(employee.id);
          } catch {
            statusMap[employee.id] = null;
          }
        }),
      );

      setAttendanceStatuses(statusMap);
    } catch (error: any) {
      showPopup(
        'error',
        'Erreur de chargement',
        error?.message || 'Impossible de charger les employés.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showPopup]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  // ========================================
  // REFRESH
  // ========================================

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadEmployees(false);
  }, [loadEmployees]);

  // ========================================
  // SEARCH
  // ========================================

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return employees;

    return employees.filter(employee => {
      const fullName = getFullName(employee).toLowerCase();
      const code = employee.employee_code?.toLowerCase() ?? '';
      const department = employee.department?.toLowerCase() ?? '';
      const position = employee.position?.toLowerCase() ?? '';

      return (
        fullName.includes(query) ||
        code.includes(query) ||
        department.includes(query) ||
        position.includes(query)
      );
    });
  }, [employees, search]);

  // ========================================
  // PAGINATION
  // ========================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEmployees.length / PAGE_SIZE),
  );

  // Keep current page valid after search or employee changes.
  useEffect(() => {
    setCurrentPage(previous => Math.min(previous, totalPages));
  }, [totalPages]);

  const paginatedEmployees = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;

    return filteredEmployees.slice(
      startIndex,
      startIndex + PAGE_SIZE,
    );
  }, [filteredEmployees, currentPage]);

  const firstEmployeeIndex =
    filteredEmployees.length === 0
      ? 0
      : (currentPage - 1) * PAGE_SIZE + 1;

  const lastEmployeeIndex = Math.min(
    currentPage * PAGE_SIZE,
    filteredEmployees.length,
  );

  const goToPage = useCallback((page: number) => {
    const safePage = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(safePage);
  }, [totalPages]);

  const handleSearch = useCallback((value: string) => {
    setSearch(value);
    setCurrentPage(1);
  }, []);

  // ========================================
  // EMPLOYEE ATTENDANCE STATE
  // ========================================

  const getEmployeeState = useCallback((
    employeeId: number,
  ): {
    type: EmployeeStateType;
    label: string;
    color: string;
    icon: 'time-outline' | 'log-in-outline' | 'checkmark-circle-outline';
    action: 'ENTRÉE' | 'SORTIE' | null;
  } => {
    const attendance = attendanceStatuses[employeeId];

    if (!attendance) {
      return {
        type: 'not_started',
        label: 'Non pointé',
        color: C.orange,
        icon: 'time-outline',
        action: 'ENTRÉE',
      };
    }

    if (!attendance.check_out) {
      return {
        type: 'checked_in',
        label: 'Entrée effectuée',
        color: C.green,
        icon: 'log-in-outline',
        action: 'SORTIE',
      };
    }

    return {
      type: 'completed',
      label: 'Journée terminée',
      color: C.blue,
      icon: 'checkmark-circle-outline',
      action: null,
    };
  }, [attendanceStatuses, C]);

  // ========================================
  // OPEN EMPLOYEE CONFIRMATION
  // ========================================

  const openEmployee = useCallback((employee: Employee) => {
    if (processingId !== null) return;

    const state = getEmployeeState(employee.id);

    if (state.type === 'completed') return;

    setSelectedEmployee(employee);
  }, [processingId, getEmployeeState]);

  // ========================================
  // REGISTER MANUAL ATTENDANCE
  // ========================================

  const handleAttendance = useCallback(async (employee: Employee) => {
    if (processingId !== null) return;

    const currentState = getEmployeeState(employee.id);

    if (currentState.type === 'completed') {
      setSelectedEmployee(null);

      showPopup(
        'info',
        'Pointage déjà terminé',
        'Cet employé a déjà enregistré son entrée et sa sortie pour aujourd’hui.',
        'Compris',
      );

      return;
    }

    try {
      setProcessingId(employee.id);

      const result = await registerAttendance(employee.id, 'manual');

      const name = getFullName(employee);

      setAttendanceStatuses(previous => ({
        ...previous,
        [employee.id]: result.attendance,
      }));

      setSelectedEmployee(null);

      if (result.action === 'check_in') {
        showPopup(
          'success',
          'Arrivée enregistrée',
          `${name}\n\nVotre arrivée a été enregistrée avec succès.\n\nHeure d’entrée : ${formatTime(result.attendance.check_in)}`,
          'Terminer',
        );
      } else {
        showPopup(
          'success',
          'Départ enregistré',
          `${name}\n\nVotre départ a été enregistré avec succès.\n\nHeure d’entrée : ${formatTime(result.attendance.check_in)}\nHeure de sortie : ${formatTime(result.attendance.check_out)}`,
          'Terminer',
        );
      }
    } catch (error: any) {
      showPopup(
        'error',
        'Pointage impossible',
        error?.message || 'Une erreur est survenue pendant le pointage.',
        'Compris',
      );

      try {
        const status = await getTodayAttendanceStatus(employee.id);

        setAttendanceStatuses(previous => ({
          ...previous,
          [employee.id]: status,
        }));
      } catch {
        // Keep the current local status if refresh fails.
      }
    } finally {
      setProcessingId(null);
    }
  }, [processingId, getEmployeeState, showPopup]);

  // ========================================
  // CONFIRM ATTENDANCE
  // ========================================

  const confirmAttendance = useCallback(() => {
    if (!selectedEmployee || processingId !== null) return;

    void handleAttendance(selectedEmployee);
  }, [selectedEmployee, processingId, handleAttendance]);

  // ========================================
  // HEADER
  // ========================================

  const renderHeader = () => (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + 10 },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.75}
        style={styles.backButton}
        onPress={() => router.back()}
      >
        <Ionicons name="arrow-back" size={23} color={C.text} />
      </TouchableOpacity>

      <View style={styles.headerTextContainer}>
        <Text style={styles.headerTitle}>Pointage manuel</Text>
        <Text style={styles.headerSubtitle}>
          Enregistrement des présences
        </Text>
      </View>

      <TouchableOpacity
        activeOpacity={0.75}
        style={styles.refreshButton}
        onPress={onRefresh}
        disabled={refreshing}
      >
        {refreshing ? (
          <ActivityIndicator size="small" color={C.primary} />
        ) : (
          <Ionicons name="refresh-outline" size={21} color={C.text} />
        )}
      </TouchableOpacity>
    </View>
  );

  // ========================================
  // DATE CARD
  // ========================================

  const renderDateCard = () => (
    <View style={styles.dateCard}>
      <View style={styles.dateIcon}>
        <Ionicons name="calendar-outline" size={23} color="#A47A00" />
      </View>

      <View style={styles.dateContent}>
        <Text style={styles.dateLabel}>DATE DU POINTAGE</Text>
        <Text style={styles.dateValue}>{formatCurrentDate()}</Text>
      </View>

      <View style={styles.offlineBadge}>
        <View style={styles.offlineDot} />
        <Text style={styles.offlineText}>OFFLINE</Text>
      </View>
    </View>
  );

  // ========================================
  // SUMMARY
  // ========================================

  const summary = useMemo(() => {
    let checkedIn = 0;
    let completed = 0;
    let notStarted = 0;

    employees.forEach(employee => {
      const attendance = attendanceStatuses[employee.id];

      if (!attendance) {
        notStarted++;
      } else if (attendance.check_out) {
        completed++;
      } else {
        checkedIn++;
      }
    });

    return {
      total: employees.length,
      checkedIn,
      completed,
      notStarted,
    };
  }, [employees, attendanceStatuses]);

  const renderSummary = () => (
    <View style={styles.summaryContainer}>
      <View style={styles.summaryCard}>
        <Text style={styles.summaryNumber}>{summary.total}</Text>
        <Text style={styles.summaryLabel}>Employés</Text>
      </View>

      <View style={styles.summaryCard}>
        <Text style={[styles.summaryNumber, { color: C.green }]}>
          {summary.checkedIn}
        </Text>
        <Text style={styles.summaryLabel}>Entrées</Text>
      </View>

      <View style={styles.summaryCard}>
        <Text style={[styles.summaryNumber, { color: C.blue }]}>
          {summary.completed}
        </Text>
        <Text style={styles.summaryLabel}>Terminés</Text>
      </View>

      <View style={styles.summaryCard}>
        <Text style={[styles.summaryNumber, { color: C.orange }]}>
          {summary.notStarted}
        </Text>
        <Text style={styles.summaryLabel}>En attente</Text>
      </View>
    </View>
  );

  // ========================================
  // EMPLOYEE CARD
  // ========================================

  const renderEmployee = ({ item }: { item: Employee }) => {
    const state = getEmployeeState(item.id);
    const attendance = attendanceStatuses[item.id];

    const isProcessing = processingId === item.id;
    const isCompleted = state.type === 'completed';

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        style={[
          styles.employeeCard,
          isCompleted && styles.completedEmployeeCard,
        ]}
        onPress={() => openEmployee(item)}
        disabled={processingId !== null || isCompleted}
      >
        <View style={styles.employeeLeft}>
          {item.photo_uri ? (
            <Image
              source={{ uri: item.photo_uri }}
              style={styles.employeePhoto}
            />
          ) : (
            <View style={styles.employeeInitials}>
              <Text style={styles.initialsText}>
                {getInitials(item)}
              </Text>
            </View>
          )}

          <View style={styles.employeeInfo}>
            <Text style={styles.employeeName} numberOfLines={1}>
              {getFullName(item)}
            </Text>

            <Text style={styles.employeeCode}>
              {item.employee_code}
            </Text>

            {!!item.department && (
              <Text style={styles.employeeDepartment} numberOfLines={1}>
                {item.department}
              </Text>
            )}

            <View style={styles.statusRow}>
              <Ionicons
                name={state.icon}
                size={13}
                color={state.color}
              />

              <Text style={[styles.statusText, { color: state.color }]}>
                {state.label}
              </Text>
            </View>

            {attendance && (
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>
                  Entrée : {formatTime(attendance.check_in)}
                </Text>

                {attendance.check_out && (
                  <Text style={styles.timeText}>
                    Sortie : {formatTime(attendance.check_out)}
                  </Text>
                )}
              </View>
            )}
          </View>
        </View>

        <View style={styles.employeeRight}>
          {isProcessing ? (
            <ActivityIndicator size="small" color={C.primary} />
          ) : isCompleted ? (
            <View style={styles.completedAction}>
              <Ionicons name="checkmark-circle" size={19} color={C.blue} />
              <Text style={styles.completedActionText}>Terminé</Text>
            </View>
          ) : (
            <View
              style={[
                styles.attendanceAction,
                {
                  backgroundColor:
                    state.type === 'not_started'
                      ? C.green
                      : C.blue,
                },
              ]}
            >
              <Ionicons
                name={
                  state.type === 'not_started'
                    ? 'log-in-outline'
                    : 'log-out-outline'
                }
                size={15}
                color="#FFFFFF"
              />

              <Text style={styles.attendanceActionText}>
                {state.action}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  // ========================================
  // PAGINATION FOOTER
  // ========================================

  const renderPagination = () => {
    if (filteredEmployees.length <= PAGE_SIZE) return null;

    return (
      <View style={styles.paginationContainer}>
        <Text style={styles.paginationInfo}>
          {firstEmployeeIndex}–{lastEmployeeIndex} sur {filteredEmployees.length}
        </Text>

        <View style={styles.paginationControls}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.paginationArrow,
              currentPage === 1 && styles.paginationDisabled,
            ]}
            onPress={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
          >
            <Ionicons
              name="chevron-back"
              size={19}
              color={currentPage === 1 ? C.secondary : C.text}
            />
          </TouchableOpacity>

          {Array.from({ length: totalPages }, (_, index) => index + 1)
            .filter(page => (
              page === 1 ||
              page === totalPages ||
              Math.abs(page - currentPage) <= 1
            ))
            .map((page, index, visiblePages) => {
              const previousPage = visiblePages[index - 1];
              const showDots =
                previousPage !== undefined &&
                page - previousPage > 1;

              return (
                <React.Fragment key={page}>
                  {showDots && (
                    <Text style={styles.paginationDots}>...</Text>
                  )}

                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[
                      styles.paginationPage,
                      currentPage === page && styles.paginationPageActive,
                    ]}
                    onPress={() => goToPage(page)}
                  >
                    <Text
                      style={[
                        styles.paginationPageText,
                        currentPage === page &&
                          styles.paginationPageTextActive,
                      ]}
                    >
                      {page}
                    </Text>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.paginationArrow,
              currentPage === totalPages && styles.paginationDisabled,
            ]}
            onPress={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            <Ionicons
              name="chevron-forward"
              size={19}
              color={currentPage === totalPages ? C.secondary : C.text}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ========================================
  // EMPTY LIST
  // ========================================

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIcon}>
        <Ionicons
          name={employees.length === 0 ? 'people-outline' : 'search-outline'}
          size={34}
          color={C.secondary}
        />
      </View>

      <Text style={styles.emptyTitle}>
        {employees.length === 0
          ? 'Aucun employé actif'
          : 'Aucun résultat'}
      </Text>

      <Text style={styles.emptyDescription}>
        {employees.length === 0
          ? 'Les employés actifs apparaîtront ici.'
          : 'Aucun employé ne correspond à votre recherche.'}
      </Text>
    </View>
  );

  // ========================================
  // CONFIRMATION MODAL
  // ========================================

  const renderConfirmationModal = () => {
    const employee = selectedEmployee;

    if (!employee) return null;

    const state = getEmployeeState(employee.id);

    if (state.type === 'completed') return null;

    const isCheckIn = state.type === 'not_started';

    const actionLabel = isCheckIn
      ? 'ENREGISTRER L’ENTRÉE'
      : 'ENREGISTRER LA SORTIE';

    const actionColor = isCheckIn ? C.green : C.blue;

    const attendance = attendanceStatuses[employee.id];

    return (
      <Modal
        visible={!!selectedEmployee}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSelectedEmployee(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={() => {
              if (processingId === null) {
                setSelectedEmployee(null);
              }
            }}
          />

          <View style={styles.confirmationCard}>
            <View style={styles.modalHandle} />

            <View
              style={[
                styles.confirmationIcon,
                { backgroundColor: `${actionColor}18` },
              ]}
            >
              <Ionicons
                name={isCheckIn ? 'log-in-outline' : 'log-out-outline'}
                size={32}
                color={actionColor}
              />
            </View>

            <Text style={styles.confirmationTitle}>
              Confirmer le pointage
            </Text>

            <Text style={styles.confirmationDescription}>
              Vérifiez les informations de l’employé avant de continuer.
            </Text>

            <View style={styles.selectedEmployeeCard}>
              {employee.photo_uri ? (
                <Image
                  source={{ uri: employee.photo_uri }}
                  style={styles.selectedPhoto}
                />
              ) : (
                <View style={styles.selectedInitials}>
                  <Text style={styles.selectedInitialsText}>
                    {getInitials(employee)}
                  </Text>
                </View>
              )}

              <View style={styles.selectedEmployeeInfo}>
                <Text style={styles.selectedEmployeeName}>
                  {getFullName(employee)}
                </Text>

                <Text style={styles.selectedEmployeeCode}>
                  {employee.employee_code}
                </Text>

                {!!employee.position && (
                  <Text style={styles.selectedEmployeePosition}>
                    {employee.position}
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.actionInformation}>
              <View
                style={[
                  styles.actionIndicator,
                  { backgroundColor: actionColor },
                ]}
              />

              <View style={styles.actionInformationContent}>
                <Text style={styles.actionInformationLabel}>
                  ACTION À EFFECTUER
                </Text>

                <Text
                  style={[
                    styles.actionInformationValue,
                    { color: actionColor },
                  ]}
                >
                  {actionLabel}
                </Text>
              </View>
            </View>

            {attendance && (
              <View style={styles.previousTimeCard}>
                <Text style={styles.previousTimeText}>
                  Heure d’entrée : {formatTime(attendance.check_in)}
                </Text>
              </View>
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.cancelButton}
                onPress={() => setSelectedEmployee(null)}
                disabled={processingId !== null}
              >
                <Text style={styles.cancelButtonText}>Annuler</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.confirmButton,
                  { backgroundColor: actionColor },
                ]}
                onPress={confirmAttendance}
                disabled={processingId !== null}
              >
                {processingId === employee.id ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color="#FFFFFF"
                    />

                    <Text style={styles.confirmButtonText}>
                      {isCheckIn ? 'Confirmer entrée' : 'Confirmer sortie'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // ========================================
  // RESULT POPUP
  // ========================================

  const renderPopup = () => {
    const icon =
      popup.type === 'success'
        ? 'checkmark-circle'
        : popup.type === 'error'
          ? 'alert-circle'
          : 'information-circle';

    const iconColor =
      popup.type === 'success'
        ? C.green
        : popup.type === 'error'
          ? C.red
          : C.blue;

    return (
      <Modal
        visible={popup.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closePopup}
      >
        <View style={styles.popupOverlay}>
          <View style={styles.popupCard}>
            <View
              style={[
                styles.popupIcon,
                { backgroundColor: `${iconColor}18` },
              ]}
            >
              <Ionicons
                name={icon as any}
                size={42}
                color={iconColor}
              />
            </View>

            <Text style={styles.popupTitle}>{popup.title}</Text>

            <Text style={styles.popupMessage}>{popup.message}</Text>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.popupButton,
                { backgroundColor: iconColor },
              ]}
              onPress={closePopup}
            >
              <Text style={styles.popupButtonText}>
                {popup.buttonText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />

      {renderHeader()}

      <FlatList
        data={paginatedEmployees}
        keyExtractor={item => String(item.id)}
        renderItem={renderEmployee}
        ListHeaderComponent={
          <View>
            {renderDateCard()}

            {renderSummary()}

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  Liste des employés
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Sélectionnez un employé pour pointer
                </Text>
              </View>

              <Text style={styles.employeeCount}>
                {filteredEmployees.length} / {employees.length}
              </Text>
            </View>

            <View style={styles.searchContainer}>
              <Ionicons
                name="search-outline"
                size={21}
                color={C.secondary}
              />

              <TextInput
                value={search}
                onChangeText={handleSearch}
                placeholder="Rechercher un employé..."
                placeholderTextColor={C.secondary}
                style={styles.searchInput}
                autoCapitalize="none"
                returnKeyType="search"
              />

              {search.length > 0 && (
                <TouchableOpacity
                  onPress={() => handleSearch('')}
                  style={styles.clearSearch}
                >
                  <Ionicons
                    name="close-circle"
                    size={20}
                    color={C.secondary}
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={loading ? null : renderEmpty()}
        ListFooterComponent={renderPagination}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.primary}
            colors={[C.primary]}
          />
        }
      />

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={C.primary} />
          <Text style={styles.loadingText}>
            Chargement des employés...
          </Text>
        </View>
      )}

      {renderConfirmationModal()}
      {renderPopup()}
    </SafeAreaView>
  );
}

// ==========================================
// STYLES
// ==========================================

function createStyles(C: {
  background: string;
  card: string;
  cardSecondary: string;
  text: string;
  secondary: string;
  border: string;
  primary: string;
  yellow: string;
  green: string;
  red: string;
  blue: string;
  orange: string;
  overlay: string;
}) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: C.background,
    },

    // HEADER

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 17,
      paddingBottom: 15,
      backgroundColor: C.background,
    },

    backButton: {
      width: 43,
      height: 43,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },

    headerTextContainer: {
      flex: 1,
      marginLeft: 12,
    },

    headerTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: C.text,
    },

    headerSubtitle: {
      fontSize: 12,
      color: C.secondary,
      marginTop: 3,
    },

    refreshButton: {
      width: 42,
      height: 42,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },

    // DATE CARD

    dateCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.yellow,
      borderRadius: 17,
      padding: 14,
      marginBottom: 15,
    },

    dateIcon: {
      width: 43,
      height: 43,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    dateContent: {
      flex: 1,
      marginLeft: 11,
    },

    dateLabel: {
      color: '#755800',
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.8,
    },

    dateValue: {
      color: '#292000',
      fontSize: 14,
      fontWeight: '800',
      marginTop: 4,
      textTransform: 'capitalize',
    },

    offlineBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.55)',
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 20,
    },

    offlineDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: C.green,
      marginRight: 5,
    },

    offlineText: {
      fontSize: 9,
      fontWeight: '900',
      color: '#315C30',
    },

    // SUMMARY

    summaryContainer: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 23,
    },

    summaryCard: {
      flex: 1,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 13,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },

    summaryNumber: {
      fontSize: 20,
      fontWeight: '900',
      color: C.text,
    },

    summaryLabel: {
      fontSize: 10,
      fontWeight: '600',
      color: C.secondary,
      marginTop: 4,
      textAlign: 'center',
    },

    // SECTION HEADER

    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },

    sectionTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: C.text,
    },

    sectionSubtitle: {
      fontSize: 12,
      color: C.secondary,
      marginTop: 4,
    },

    employeeCount: {
      fontSize: 12,
      fontWeight: '800',
      color: C.primary,
    },

    // SEARCH

    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 13,
      height: 48,
      marginBottom: 13,
    },

    searchInput: {
      flex: 1,
      marginLeft: 9,
      color: C.text,
      fontSize: 14,
      paddingVertical: 0,
    },

    clearSearch: {
      padding: 4,
    },

    // EMPLOYEE LIST

    listContent: {
      paddingHorizontal: 16,
      paddingBottom: 35,
      flexGrow: 1,
    },

    employeeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: C.card,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: C.border,
      padding: 12,
      marginBottom: 9,
    },

    completedEmployeeCard: {
      opacity: 0.82,
    },

    employeeLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      minWidth: 0,
    },

    employeePhoto: {
      width: 51,
      height: 51,
      borderRadius: 15,
      backgroundColor: C.cardSecondary,
    },

    employeeInitials: {
      width: 51,
      height: 51,
      borderRadius: 15,
      backgroundColor: C.cardSecondary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: C.border,
    },

    initialsText: {
      fontSize: 17,
      fontWeight: '900',
      color: C.primary,
    },

    employeeInfo: {
      flex: 1,
      marginLeft: 11,
      minWidth: 0,
    },

    employeeName: {
      fontSize: 14,
      fontWeight: '800',
      color: C.text,
    },

    employeeCode: {
      fontSize: 11,
      fontWeight: '700',
      color: C.primary,
      marginTop: 3,
    },

    employeeDepartment: {
      fontSize: 11,
      color: C.secondary,
      marginTop: 3,
    },

    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 6,
    },

    statusText: {
      fontSize: 11,
      fontWeight: '700',
      marginLeft: 4,
    },

    timeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 9,
      marginTop: 5,
    },

    timeText: {
      fontSize: 10,
      fontWeight: '600',
      color: C.secondary,
    },

    employeeRight: {
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 7,
    },

    // ENTRÉE / SORTIE BUTTON ON CARD

    attendanceAction: {
      minWidth: 83,
      height: 34,
      borderRadius: 10,
      paddingHorizontal: 9,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },

    attendanceActionText: {
      fontSize: 11,
      fontWeight: '900',
      color: '#FFFFFF',
    },

    completedAction: {
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 63,
      gap: 2,
    },

    completedActionText: {
      fontSize: 10,
      fontWeight: '800',
      color: C.blue,
    },

    // PAGINATION

    paginationContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 12,
      paddingBottom: 15,
      marginTop: 3,
      borderTopWidth: 1,
      borderTopColor: C.border,
    },

    paginationInfo: {
      fontSize: 12,
      fontWeight: '700',
      color: C.secondary,
      marginBottom: 12,
    },

    paginationControls: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },

    paginationArrow: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    paginationDisabled: {
      opacity: 0.4,
    },

    paginationPage: {
      minWidth: 35,
      height: 36,
      paddingHorizontal: 7,
      borderRadius: 10,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    paginationPageActive: {
      backgroundColor: C.primary,
      borderColor: C.primary,
    },

    paginationPageText: {
      fontSize: 12,
      fontWeight: '800',
      color: C.text,
    },

    paginationPageTextActive: {
      color: '#FFFFFF',
    },

    paginationDots: {
      fontSize: 13,
      fontWeight: '800',
      color: C.secondary,
      paddingHorizontal: 2,
    },

    // EMPTY

    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 55,
      paddingHorizontal: 25,
    },

    emptyIcon: {
      width: 70,
      height: 70,
      borderRadius: 22,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 15,
    },

    emptyTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: C.text,
    },

    emptyDescription: {
      fontSize: 12,
      color: C.secondary,
      textAlign: 'center',
      marginTop: 7,
      lineHeight: 18,
    },

    // LOADING

    loadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: C.background,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10,
    },

    loadingText: {
      fontSize: 13,
      fontWeight: '600',
      color: C.secondary,
      marginTop: 12,
    },

    // MODAL OVERLAY

    modalOverlay: {
      flex: 1,
      backgroundColor: C.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },

    confirmationCard: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: C.card,
      borderRadius: 23,
      padding: 21,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: C.border,
    },

    modalHandle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.border,
      marginBottom: 19,
    },

    confirmationIcon: {
      width: 65,
      height: 65,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },

    confirmationTitle: {
      fontSize: 19,
      fontWeight: '900',
      color: C.text,
      textAlign: 'center',
    },

    confirmationDescription: {
      fontSize: 12,
      color: C.secondary,
      textAlign: 'center',
      lineHeight: 17,
      marginTop: 7,
      marginBottom: 17,
    },

    selectedEmployeeCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.cardSecondary,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 15,
      padding: 12,
    },

    selectedPhoto: {
      width: 54,
      height: 54,
      borderRadius: 16,
    },

    selectedInitials: {
      width: 54,
      height: 54,
      borderRadius: 16,
      backgroundColor: C.card,
      alignItems: 'center',
      justifyContent: 'center',
    },

    selectedInitialsText: {
      fontSize: 18,
      fontWeight: '900',
      color: C.primary,
    },

    selectedEmployeeInfo: {
      flex: 1,
      marginLeft: 11,
    },

    selectedEmployeeName: {
      fontSize: 15,
      fontWeight: '800',
      color: C.text,
    },

    selectedEmployeeCode: {
      fontSize: 11,
      fontWeight: '800',
      color: C.primary,
      marginTop: 4,
    },

    selectedEmployeePosition: {
      fontSize: 11,
      color: C.secondary,
      marginTop: 3,
    },

    actionInformation: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.cardSecondary,
      borderRadius: 13,
      padding: 12,
      marginTop: 13,
    },

    actionIndicator: {
      width: 4,
      height: 35,
      borderRadius: 3,
      marginRight: 11,
    },

    actionInformationContent: {
      flex: 1,
    },

    actionInformationLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: C.secondary,
      letterSpacing: 0.5,
    },

    actionInformationValue: {
      fontSize: 13,
      fontWeight: '900',
      marginTop: 4,
    },

    previousTimeCard: {
      width: '100%',
      padding: 10,
      borderRadius: 10,
      backgroundColor: C.cardSecondary,
      marginTop: 9,
    },

    previousTimeText: {
      fontSize: 11,
      color: C.secondary,
      fontWeight: '600',
      textAlign: 'center',
    },

    modalButtons: {
      width: '100%',
      flexDirection: 'row',
      gap: 10,
      marginTop: 20,
    },

    cancelButton: {
      flex: 1,
      height: 47,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.cardSecondary,
      borderWidth: 1,
      borderColor: C.border,
    },

    cancelButtonText: {
      fontSize: 13,
      fontWeight: '800',
      color: C.secondary,
    },

    confirmButton: {
      flex: 1.5,
      minHeight: 47,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 8,
    },

    confirmButtonText: {
      fontSize: 12,
      fontWeight: '900',
      color: '#FFFFFF',
    },

    // RESULT POPUP

    popupOverlay: {
      flex: 1,
      backgroundColor: C.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 25,
    },

    popupCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 23,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: C.border,
    },

    popupIcon: {
      width: 75,
      height: 75,
      borderRadius: 25,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 17,
    },

    popupTitle: {
      fontSize: 19,
      fontWeight: '900',
      color: C.text,
      textAlign: 'center',
    },

    popupMessage: {
      fontSize: 13,
      color: C.secondary,
      textAlign: 'center',
      lineHeight: 20,
      marginTop: 11,
    },

    popupButton: {
      width: '100%',
      height: 47,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 22,
    },

    popupButtonText: {
      fontSize: 13,
      fontWeight: '900',
      color: '#FFFFFF',
    },
  });
}
