/**
 * LIFE'S ART STAFF
 * EMPLOYEE DETAILS SCREEN
 *
 * File: app/employees/details.tsx
 *
 * FEATURES:
 * - Employee details
 * - Profile photo + QR Code
 * - 1-column personal information
 * - Facial recognition status + re-enroll shortcut
 * - Professional PDF badge export
 * - PDF photo converted to Base64
 * - Edit / Delete / Activate / Deactivate
 * - Custom popup alerts and confirmations
 * - SQLite OFFLINE
 * - Light / Dark Theme
 * - Android Edge-to-Edge Safe Area
 */

import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  ActivityIndicator,
  StatusBar,
  Modal,
} from 'react-native';

import {
  useLocalSearchParams,
  useRouter,
  useFocusEffect,
} from 'expo-router';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

import { useTheme } from '../../contexts/ThemeContext';

import {
  getEmployeeById,
  deleteEmployee,
  activateEmployee,
  deactivateEmployee,
} from '../../services/employee';

import type { Employee } from '../../models/Employee';

// ======================================================
// CONSTANTS
// ======================================================

const AVATAR_SIZE = 120;

// ======================================================
// TYPES
// ======================================================

type PopupType =
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'confirm';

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

const getFullName = (employee: Employee) =>
  `${employee.first_name || ''} ${employee.last_name || ''}`.trim();

const getInitials = (employee: Employee) => {
  const first = employee.first_name?.trim()?.charAt(0) ?? '';
  const last = employee.last_name?.trim()?.charAt(0) ?? '';

  return `${first}${last}`.toUpperCase() || 'EM';
};

const escapeHtml = (value: string) => {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };

  return value.replace(/[&<>"']/g, char => entities[char]);
};

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (value: string) => {
  if (!value) return '';

  const parts = value.split('-');

  return parts.length === 3
    ? `${parts[2]}/${parts[1]}/${parts[0]}`
    : value;
};

function isDarkShadow(background: string): boolean {
  return background === '#000000';
}

const pressed = (base: any) =>
  ({ pressed: isPressed }: { pressed: boolean }) => [
    base,
    isPressed && { opacity: 0.85 },
  ];

// ======================================================
// EMPLOYEE PHOTO BASE64
// ======================================================

const getEmployeePhotoBase64 = async (
  photoUri?: string | null,
): Promise<string | null> => {
  if (!photoUri || !photoUri.trim()) {
    return null;
  }

  try {
    const uri = photoUri.trim();

    if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(uri)) {
      return uri;
    }

    let localUri = uri;

    if (/^https?:\/\//i.test(uri)) {
      const cacheDirectory = FileSystem.cacheDirectory;

      if (!cacheDirectory) {
        throw new Error('Cache directory indisponible.');
      }

      const extensionMatch = uri
        .split('?')[0]
        .match(/\.(png|webp|gif|jpe?g)$/i);

      const extension = extensionMatch
        ? extensionMatch[1].toLowerCase()
        : 'jpg';

      const destination =
        `${cacheDirectory}employee-photo-${Date.now()}.${extension}`;

      const downloaded = await FileSystem.downloadAsync(
        uri,
        destination,
      );

      if (downloaded.status < 200 || downloaded.status >= 300) {
        throw new Error('Téléchargement de la photo échoué.');
      }

      localUri = downloaded.uri;
    }

    if (/^content:\/\//i.test(localUri)) {
      const cacheDirectory = FileSystem.cacheDirectory;

      if (!cacheDirectory) {
        throw new Error('Cache directory indisponible.');
      }

      const destination =
        `${cacheDirectory}employee-photo-${Date.now()}.jpg`;

      await FileSystem.copyAsync({
        from: localUri,
        to: destination,
      });

      localUri = destination;
    }

    const base64 = await FileSystem.readAsStringAsync(localUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    if (!base64) {
      throw new Error('La photo est vide.');
    }

    let mimeType = 'image/jpeg';

    if (base64.startsWith('iVBORw0KGgo')) {
      mimeType = 'image/png';
    } else if (base64.startsWith('R0lGOD')) {
      mimeType = 'image/gif';
    } else if (base64.startsWith('UklGR')) {
      mimeType = 'image/webp';
    }

    return `data:${mimeType};base64,${base64}`;
  } catch (error) {
    console.error('EMPLOYEE PHOTO BASE64 ERROR:', error);
    return null;
  }
};

// ======================================================
// DYNAMIC STYLES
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
      paddingBottom: 80,
    },

    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: C.background,
      padding: 20,
    },

    loadingText: {
      marginTop: 15,
      fontSize: 14,
      color: C.secondary,
    },

    emptyTitle: {
      marginTop: 15,
      fontSize: 18,
      fontWeight: '800',
      color: C.text,
    },

    backButton: {
      marginTop: 20,
      backgroundColor: C.primary,
      paddingHorizontal: 30,
      paddingVertical: 12,
      borderRadius: 12,
    },

    backButtonText: {
      fontWeight: '800',
      color: '#171717',
    },

    // HEADER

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
      textAlign: 'center',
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

    // PROFILE

    profileCard: {
      backgroundColor: C.card,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: C.border,
      marginBottom: 24,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDarkShadow(C.background) ? 0.35 : 0.06,
      shadowRadius: 12,
      elevation: 3,
    },

    profileBand: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 88,
      backgroundColor: C.primary,
    },

    profileBandAccent: {
      position: 'absolute',
      top: 0,
      right: -30,
      width: 150,
      height: 88,
      backgroundColor: C.primaryDark,
      opacity: 0.18,
      transform: [{ skewX: '-24deg' }],
    },

    profileTopRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      width: '100%',
      marginTop: 20,
      marginBottom: 18,
      gap: 14,
    },

    avatarWrapper: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      position: 'relative',
    },

    avatarRing: {
      width: '100%',
      height: '100%',
      borderRadius: 28,
      borderWidth: 4,
      borderColor: C.card,
      overflow: 'hidden',
      backgroundColor: C.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.18,
      shadowRadius: 8,
      elevation: 5,
    },

    avatarImage: {
      width: '100%',
      height: '100%',
    },

    avatarFallback: {
      width: '100%',
      height: '100%',
      backgroundColor: C.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    avatarInitials: {
      fontSize: 42,
      fontWeight: '900',
      color: C.primaryDark,
    },

    avatarStatusDot: {
      position: 'absolute',
      bottom: 6,
      right: 6,
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 3,
      borderColor: C.card,
    },

    qrMiniWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },

    qrMiniBox: {
      padding: 8,
      borderRadius: 16,
      backgroundColor: '#FFFFFF',
      borderWidth: 1,
      borderColor: C.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
      elevation: 4,
    },

    qrMiniLabel: {
      fontSize: 9.5,
      fontWeight: '900',
      color: C.secondary,
      letterSpacing: 1,
      textTransform: 'uppercase',
    },

    employeeName: {
      fontSize: 23,
      fontWeight: '900',
      color: C.text,
      textAlign: 'center',
      letterSpacing: 0.2,
    },

    employeePosition: {
      fontSize: 14,
      color: C.secondary,
      marginTop: 5,
      textAlign: 'center',
      fontWeight: '600',
    },

    profileBadgesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 16,
    },

    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 20,
    },

    statusBadgeActive: {
      backgroundColor: C.successSoft,
    },

    statusBadgeInactive: {
      backgroundColor: C.dangerSoft,
    },

    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },

    statusText: {
      fontSize: 11.5,
      fontWeight: '900',
      letterSpacing: 0.6,
    },

    matriculeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 20,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },

    matriculeLabel: {
      fontSize: 10.5,
      fontWeight: '700',
      color: C.secondary,
    },

    matriculeValue: {
      fontSize: 11.5,
      fontWeight: '900',
      color: C.text,
    },

    // SECTIONS

    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 12,
      paddingHorizontal: 2,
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
      fontSize: 15,
      fontWeight: '900',
      color: C.text,
      letterSpacing: 0.2,
    },

    sectionCard: {
      backgroundColor: C.card,
      borderRadius: 20,
      padding: 14,
      marginBottom: 24,
      borderWidth: 1,
      borderColor: C.border,
    },

    // INFORMATION GRID

    infoGrid: {
      flexDirection: 'column',
      width: '100%',
    },

    infoCellWrapper: {
      width: '100%',
      paddingHorizontal: 0,
      marginBottom: 10,
    },

    infoCell: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      backgroundColor: C.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: C.border,
      minHeight: 72,
    },

    infoCellIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: C.card,
      alignItems: 'center',
      justifyContent: 'center',
    },

    infoCellContent: {
      flex: 1,
      minWidth: 0,
    },

    infoCellLabel: {
      fontSize: 9.5,
      color: C.secondary,
      fontWeight: '800',
      marginBottom: 3,
      letterSpacing: 0.6,
    },

    infoCellValue: {
      fontSize: 13,
      fontWeight: '800',
      color: C.text,
      lineHeight: 17,
    },

    // ACTIONS

    actionsRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      justifyContent: 'space-between',
      gap: 10,
      width: '100%',
      marginBottom: 12,
    },

    pdfButton: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: C.primary,
      borderRadius: 15,
      minHeight: 56,
      paddingHorizontal: 8,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.18,
      shadowRadius: 5,
      elevation: 4,
    },

    pdfButtonText: {
      color: '#171717',
      fontSize: 12,
      fontWeight: '900',
      textAlign: 'center',
      flexShrink: 1,
    },

    deleteButton: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      minHeight: 56,
      borderRadius: 15,
      backgroundColor: C.dangerSoft,
      borderWidth: 1.5,
      borderColor: C.danger,
      paddingHorizontal: 8,
    },

    deleteButtonText: {
      fontSize: 12,
      fontWeight: '900',
      color: C.danger,
      textAlign: 'center',
      flexShrink: 1,
    },

    // FOOTER

    footerDivider: {
      width: 44,
      height: 3,
      borderRadius: 3,
      backgroundColor: C.primary,
      alignSelf: 'center',
      marginBottom: 10,
    },

    footer: {
      textAlign: 'center',
      fontSize: 11,
      fontWeight: '600',
      color: C.secondary,
    },

    // LOADING OVERLAY

    actionOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: C.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 10,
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
// MAIN SCREEN
// ======================================================

export default function EmployeeDetailsScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{ id: string }>();

  const employeeId = Number(params.id);

  // SAFE AREA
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
      success: colors.success,
      successSoft: isDark ? '#123B2B' : '#E8F7EF',
      danger: colors.danger,
      dangerSoft: isDark ? '#3A1717' : '#FDECEC',
      input: isDark ? '#111111' : '#FFFFFF',
      overlay: isDark
        ? 'rgba(0,0,0,0.78)'
        : 'rgba(0,0,0,0.45)',
    }),
    [isDark, colors],
  );

  const styles = useMemo(() => createStyles(C), [C]);

  // ====================================================
  // STATES
  // ====================================================

  const [employee, setEmployee] = useState<Employee | null>(null);

  const [loading, setLoading] = useState(true);

  const [actionLoading, setActionLoading] = useState(false);

  const [pdfLoading, setPdfLoading] = useState(false);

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

  const qrRef = useRef<any>(null);

  // ====================================================
  // CUSTOM POPUP
  // ====================================================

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
    setPopup(previous => ({
      ...previous,
      visible: false,
      onConfirm: undefined,
    }));
  };

  const handlePopupConfirm = async () => {
    const callback = popup.onConfirm;

    closePopup();

    if (callback) {
      await callback();
    }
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

  // ====================================================
  // LOAD EMPLOYEE
  // ====================================================

  const loadEmployee = useCallback(async () => {
    if (!employeeId || Number.isNaN(employeeId)) {
      setLoading(false);

      showPopup(
        'error',
        'Erreur',
        'Identifiant employé invalide.',
        {
          onConfirm: () => router.back(),
        },
      );

      return;
    }

    try {
      setLoading(true);

      const result = await getEmployeeById(employeeId);

      if (!result) {
        setEmployee(null);
        return;
      }

      setEmployee(result);
    } catch (error) {
      console.error('LOAD EMPLOYEE ERROR:', error);

      showPopup(
        'error',
        'Erreur',
        'Impossible de charger les informations du salarié.',
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId, router]);

  useFocusEffect(
    useCallback(() => {
      loadEmployee();
    }, [loadEmployee]),
  );

  // ====================================================
  // EDIT EMPLOYEE
  // ====================================================

  const handleEdit = () => {
    if (!employee) return;

    router.push({
      pathname: '/employees/edit',
      params: {
        id: String(employee.id),
      },
    });
  };

  // ====================================================
  // DELETE EMPLOYEE
  // ====================================================

  const handleDelete = () => {
    if (!employee) return;

    showPopup(
      'confirm',
      'Supprimer le salarié',
      `Voulez-vous vraiment supprimer ${getFullName(employee)} ?`,
      {
        showCancel: true,
        confirmText: 'Supprimer',
        cancelText: 'Annuler',

        onConfirm: async () => {
          try {
            setActionLoading(true);

            await deleteEmployee(Number(employee.id));

            showPopup(
              'success',
              'Suppression réussie',
              'Le salarié a été supprimé.',
              {
                onConfirm: () => router.back(),
              },
            );
          } catch (error) {
            console.error('DELETE EMPLOYEE ERROR:', error);

            showPopup(
              'error',
              'Erreur',
              error instanceof Error
                ? error.message
                : 'Impossible de supprimer ce salarié.',
            );
          } finally {
            setActionLoading(false);
          }
        },
      },
    );
  };

  // ====================================================
  // ACTIVATE / DEACTIVATE (kept for future reuse)
  // ====================================================

  const _handleToggleStatus = () => {
    if (!employee) return;

    const currentlyActive =
      employee.is_active === 1 ||
      employee.is_active === true ||
      employee.status === 'active';

    const nextStatus = !currentlyActive;

    showPopup(
      'confirm',
      nextStatus ? 'Activer le salarié' : 'Désactiver le salarié',
      nextStatus
        ? 'Voulez-vous activer ce salarié ?'
        : 'Voulez-vous désactiver ce salarié ?',
      {
        showCancel: true,
        confirmText: 'Confirmer',
        cancelText: 'Annuler',

        onConfirm: async () => {
          try {
            setActionLoading(true);

            if (nextStatus) {
              await activateEmployee(Number(employee.id));
            } else {
              await deactivateEmployee(Number(employee.id));
            }

            await loadEmployee();

            showPopup(
              'success',
              'Opération réussie',
              nextStatus
                ? 'Salarié activé avec succès.'
                : 'Salarié désactivé avec succès.',
            );
          } catch (error) {
            console.error('STATUS ERROR:', error);

            showPopup(
              'error',
              'Erreur',
              error instanceof Error
                ? error.message
                : 'Impossible de modifier le statut.',
            );
          } finally {
            setActionLoading(false);
          }
        },
      },
    );
  };

  // ====================================================
  // PDF BADGE
  // ====================================================

  const handleGeneratePDF = async () => {
    if (!employee || pdfLoading) return;

    try {
      setPdfLoading(true);

      const photoBase64 = await getEmployeePhotoBase64(
        employee.photo_uri,
      );

      const generatePDF = (qrData?: string) => {
        const name = getFullName(employee);
        const initialsText = getInitials(employee);
        const matricule = employee.employee_code || 'N/A';
        const position = employee.position || 'Non renseigné';
        const department = employee.department || 'Non renseigné';
        const phone = employee.phone || 'Non renseigné';
        const email = employee.email || 'Non renseigné';
        const issued = formatDisplayDate(getLocalDate());

        const photo = photoBase64
          ? `<img src="${photoBase64}" class="photo" />`
          : `<div class="photo photo-placeholder">${escapeHtml(initialsText)}</div>`;

        const qrImage = qrData
          ? `<img src="${qrData}" class="qr" />`
          : `<div class="qr qr-placeholder">QR CODE</div>`;

        return `
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  padding: 24px 0;
  font-family: Arial, Helvetica, sans-serif;
  background: #ffffff;
  color: #171923;
}

.badge {
  position: relative;
  width: 360px;
  margin: 0 auto;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 22px;
  overflow: hidden;
  text-align: center;
}

.header {
  position: relative;
  background: #F4C542;
  padding: 22px 18px 56px 18px;
  overflow: hidden;
}

.header::after {
  content: "";
  position: absolute;
  top: -30px;
  right: -40px;
  width: 150px;
  height: 150px;
  border-radius: 50%;
  background: rgba(23, 25, 35, 0.08);
}

.header::before {
  content: "";
  position: absolute;
  bottom: -60px;
  left: -30px;
  width: 130px;
  height: 130px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.22);
}

.brand {
  position: relative;
  z-index: 1;
  font-size: 24px;
  font-weight: 900;
  letter-spacing: 2px;
  color: #171923;
}

.subtitle {
  position: relative;
  z-index: 1;
  margin-top: 6px;
  font-size: 9.5px;
  font-weight: bold;
  letter-spacing: 2.2px;
  color: #393323;
}

.photo-wrap {
  margin-top: -46px;
  position: relative;
  z-index: 2;
}

.photo {
  display: block;
  width: 112px;
  height: 112px;
  margin: 0 auto;
  border-radius: 20px;
  object-fit: cover;
  border: 4px solid #ffffff;
  box-shadow: 0 0 0 3px #F4C542;
  background: #f3f4f6;
}

.photo-placeholder {
  background: #FFF8DB;
  color: #171923;
  font-size: 40px;
  font-weight: 900;
  line-height: 104px;
  text-align: center;
}

.identity {
  padding: 16px 22px 0 22px;
}

.name {
  font-size: 21px;
  font-weight: 900;
  letter-spacing: 0.3px;
  color: #171923;
}

.position {
  margin-top: 6px;
  font-size: 12px;
  font-weight: bold;
  color: #737B8C;
}

.chip {
  display: inline-block;
  margin-top: 12px;
  padding: 6px 14px;
  border-radius: 20px;
  background: #FFF8DB;
  border: 1px solid #F4C542;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #171923;
}

.info {
  margin: 18px 22px 0 22px;
  padding: 4px 14px;
  text-align: left;
  background: #fafafa;
  border: 1px solid #eeeeee;
  border-radius: 14px;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 9px 0;
  font-size: 10.5px;
  border-bottom: 1px solid #ececec;
}

.row:last-child {
  border-bottom: none;
}

.label {
  color: #737B8C;
  font-weight: bold;
  letter-spacing: 0.4px;
}

.value {
  max-width: 190px;
  text-align: right;
  font-weight: 900;
  color: #171923;
}

.qr-section {
  padding: 20px 22px 18px 22px;
}

.qr-box {
  display: inline-block;
  padding: 10px;
  background: #ffffff;
  border: 2px solid #F4C542;
  border-radius: 16px;
}

.qr {
  display: block;
  width: 118px;
  height: 118px;
}

.qr-placeholder {
  line-height: 118px;
  font-size: 11px;
  font-weight: 900;
  color: #737B8C;
}

.qr-help {
  margin-top: 10px;
  font-size: 9.5px;
  font-weight: bold;
  letter-spacing: 0.5px;
  color: #737B8C;
}

.footer {
  background: #171923;
  padding: 12px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.footer-left {
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 1.4px;
  color: #F4C542;
}

.footer-right {
  font-size: 8.5px;
  font-weight: bold;
  letter-spacing: 0.6px;
  color: #d1d5db;
}

.accent-bar {
  height: 6px;
  background: #F4C542;
}
</style>
</head>

<body>
<div class="badge">
  <div class="header">
    <div class="brand">LIFE'S ART</div>
    <div class="subtitle">EMPLOYEE IDENTIFICATION CARD</div>
  </div>

  <div class="photo-wrap">
    ${photo}
  </div>

  <div class="identity">
    <div class="name">${escapeHtml(name)}</div>
    <div class="position">${escapeHtml(position)}</div>
    <div class="chip">MATRICULE · ${escapeHtml(matricule)}</div>
  </div>

  <div class="info">
    <div class="row">
      <span class="label">DÉPARTEMENT</span>
      <span class="value">${escapeHtml(department)}</span>
    </div>

    <div class="row">
      <span class="label">TÉLÉPHONE</span>
      <span class="value">${escapeHtml(phone)}</span>
    </div>

    <div class="row">
      <span class="label">EMAIL</span>
      <span class="value">${escapeHtml(email)}</span>
    </div>
  </div>

  <div class="qr-section">
    <div class="qr-box">${qrImage}</div>
    <div class="qr-help">
      SCANNER POUR IDENTIFIER LE SALARIÉ
    </div>
  </div>

  <div class="footer">
    <span class="footer-left">LIFE'S ART STAFF MANAGEMENT</span>
    <span class="footer-right">ÉMIS LE ${escapeHtml(issued)}</span>
  </div>

  <div class="accent-bar"></div>
</div>
</body>
</html>
        `;
      };

      const printWithQR = async (qrData?: string) => {
        const result = await Print.printToFileAsync({
          html: generatePDF(qrData),
          width: 420,
          height: 760,
        });

        const canShare = await Sharing.isAvailableAsync();

        if (canShare) {
          await Sharing.shareAsync(result.uri, {
            mimeType: 'application/pdf',
            dialogTitle: 'Badge salarié',
            UTI: 'com.adobe.pdf',
          });
        } else {
          showPopup(
            'success',
            'PDF généré',
            `Fichier PDF : ${result.uri}`,
          );
        }
      };

      if (qrRef.current?.toDataURL) {
        qrRef.current.toDataURL((data: string) => {
          printWithQR(`data:image/png;base64,${data}`)
            .catch(error => {
              console.error('PDF ERROR:', error);

              showPopup(
                'error',
                'Erreur PDF',
                'Impossible de générer le PDF.',
              );
            })
            .finally(() => {
              setPdfLoading(false);
            });
        });
      } else {
        await printWithQR();
        setPdfLoading(false);
      }
    } catch (error) {
      console.error('GENERATE PDF ERROR:', error);

      setPdfLoading(false);

      showPopup(
        'error',
        'Erreur PDF',
        'Impossible de générer le badge PDF.',
      );
    }
  };

  // ====================================================
  // POPUP MODAL
  // ====================================================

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
              style={[
                styles.popupIconBox,
                { backgroundColor: appearance.background },
              ]}
            >
              <Ionicons
                name={appearance.icon}
                size={37}
                color={appearance.color}
              />
            </View>

            <Text style={styles.popupTitle}>
              {popup.title}
            </Text>

            <Text style={styles.popupMessage}>
              {popup.message}
            </Text>

            <View style={styles.popupButtons}>
              {popup.showCancel && (
                <Pressable
                  style={styles.popupCancelButton}
                  onPress={closePopup}
                >
                  <Text style={styles.popupCancelText}>
                    {popup.cancelText}
                  </Text>
                </Pressable>
              )}

              <Pressable
                style={styles.popupConfirmButton}
                onPress={handlePopupConfirm}
              >
                <Text style={styles.popupConfirmText}>
                  {popup.confirmText}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // ====================================================
  // LOADING
  // ====================================================

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={C.background}
          translucent={false}
        />

        <ActivityIndicator
          size="large"
          color={C.primary}
        />

        <Text style={styles.loadingText}>
          Chargement des informations...
        </Text>

        {renderPopupModal()}
      </View>
    );
  }

  // ====================================================
  // NOT FOUND
  // ====================================================

  if (!employee) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={C.background}
          translucent={false}
        />

        <Ionicons
          name="person-outline"
          size={55}
          color={C.secondary}
        />

        <Text style={styles.emptyTitle}>
          Salarié introuvable
        </Text>

        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>
            Retour
          </Text>
        </Pressable>

        {renderPopupModal()}
      </View>
    );
  }

  // ====================================================
  // EMPLOYEE DATA
  // ====================================================

  const fullName = getFullName(employee);
  const initials = getInitials(employee);

  const isActive =
    employee.is_active === 1 ||
    employee.is_active === true ||
    employee.status === 'active';

  const qrValue =
    employee.qr_code ||
    `LIFESART-STAFF:${employee.employee_code}`;

  // ====================================================
  // SECTION TITLE
  // ====================================================

  const SectionTitle = ({
    title,
    icon,
  }: {
    title: string;
    icon: keyof typeof Ionicons.glyphMap;
  }) => (
    <View style={styles.sectionTitleRow}>
      <View style={styles.sectionIconBox}>
        <Ionicons
          name={icon}
          size={16}
          color={C.primaryDark}
        />
      </View>

      <Text style={styles.sectionHeading}>
        {title}
      </Text>
    </View>
  );

  // ====================================================
  // INFORMATION CELL
  // ====================================================

  const InfoCell = ({
    label,
    value,
    icon,
  }: {
    label: string;
    value?: string | null;
    icon: keyof typeof Ionicons.glyphMap;
  }) => (
    <View style={styles.infoCellWrapper}>
      <View style={styles.infoCell}>
        <View style={styles.infoCellIcon}>
          <Ionicons
            name={icon}
            size={16}
            color={C.primaryDark}
          />
        </View>

        <View style={styles.infoCellContent}>
          <Text style={styles.infoCellLabel}>
            {label}
          </Text>

          <Text
            style={styles.infoCellValue}
            numberOfLines={2}
          >
            {value || 'Non renseigné'}
          </Text>
        </View>
      </View>
    </View>
  );

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.background}
        translucent={false}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 0) + 12,
            paddingBottom: Math.max(insets.bottom, 0) + 80,
          },
        ]}
      >
        {/* HEADER */}

        <View style={styles.header}>
          <Pressable
            style={styles.headerButton}
            onPress={() => router.back()}
          >
            <Ionicons
              name="arrow-back"
              size={22}
              color={C.text}
            />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>
              Détails de l'employé
            </Text>

            <Text style={styles.headerSubtitle}>
              Fiche personnelle
            </Text>
          </View>

          <Pressable
            style={styles.headerButton}
            onPress={handleEdit}
          >
            <Ionicons
              name="create-outline"
              size={22}
              color={C.primaryDark}
            />
          </Pressable>
        </View>

        {/* PROFILE CARD */}

        <View style={styles.profileCard}>
          <View style={styles.profileBand} />
          <View style={styles.profileBandAccent} />

          <View style={styles.profileTopRow}>
            <View style={styles.avatarWrapper}>
              <View style={styles.avatarRing}>
                {employee.photo_uri ? (
                  <Image
                    source={{ uri: employee.photo_uri }}
                    style={styles.avatarImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarInitials}>
                      {initials}
                    </Text>
                  </View>
                )}
              </View>

              <View
                style={[
                  styles.avatarStatusDot,
                  {
                    backgroundColor: isActive
                      ? C.success
                      : C.danger,
                  },
                ]}
              />
            </View>

            <View style={styles.qrMiniWrapper}>
              <View style={styles.qrMiniBox}>
                <QRCode
                  value={qrValue}
                  size={92}
                  color="#171A21"
                  backgroundColor="#FFFFFF"
                  getRef={(ref: any) => {
                    qrRef.current = ref;
                  }}
                />
              </View>

              <Text style={styles.qrMiniLabel}>
                QR Code
              </Text>
            </View>
          </View>

          <Text style={styles.employeeName}>
            {fullName}
          </Text>

          <Text style={styles.employeePosition}>
            {employee.position || 'Poste non renseigné'}
          </Text>

          <View style={styles.profileBadgesRow}>
            <View
              style={[
                styles.statusBadge,
                isActive
                  ? styles.statusBadgeActive
                  : styles.statusBadgeInactive,
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: isActive
                      ? C.success
                      : C.danger,
                  },
                ]}
              />

              <Text
                style={[
                  styles.statusText,
                  {
                    color: isActive
                      ? C.success
                      : C.danger,
                  },
                ]}
              >
                {isActive ? 'ACTIF' : 'INACTIF'}
              </Text>
            </View>

            <View style={styles.matriculeChip}>
              <Text style={styles.matriculeLabel}>
                Matricule
              </Text>

              <Text style={styles.matriculeValue}>
                {employee.employee_code || 'N/A'}
              </Text>
            </View>
          </View>
        </View>

        {/* PERSONAL INFORMATION */}

        <SectionTitle
          title="Informations personnelles"
          icon="person-outline"
        />

        <View style={styles.sectionCard}>
          <View style={styles.infoGrid}>
            <InfoCell
              label="TÉLÉPHONE"
              value={employee.phone}
              icon="call-outline"
            />

            <InfoCell
              label="EMAIL"
              value={employee.email}
              icon="mail-outline"
            />

            <InfoCell
              label="DÉPARTEMENT"
              value={employee.department}
              icon="business-outline"
            />

            <InfoCell
              label="POSTE"
              value={employee.position}
              icon="briefcase-outline"
            />
          </View>
        </View>

        {/* PDF + DELETE */}

        <View style={styles.actionsRow}>
          <Pressable
            style={({ pressed: isPressed }) => [
              styles.pdfButton,
              (pdfLoading || isPressed) && { opacity: 0.8 },
            ]}
            onPress={handleGeneratePDF}
            disabled={pdfLoading}
          >
            {pdfLoading ? (
              <ActivityIndicator
                size="small"
                color="#171717"
              />
            ) : (
              <Ionicons
                name="print-outline"
                size={19}
                color="#171717"
              />
            )}

            <Text style={styles.pdfButtonText}>
              {pdfLoading
                ? 'Génération...'
                : 'Exporter badge PDF'}
            </Text>
          </Pressable>

          <Pressable
            style={pressed(styles.deleteButton)}
            onPress={handleDelete}
          >
            <Ionicons
              name="trash-outline"
              size={19}
              color={C.danger}
            />

            <Text style={styles.deleteButtonText}>
              Supprimer
            </Text>
          </Pressable>
        </View>

        {/* FOOTER */}

        <View style={styles.footerDivider} />

        <Text style={styles.footer}>
          Life's Art · Fiche employé sécurisée
        </Text>
      </ScrollView>

      {/* CUSTOM POPUP */}

      {renderPopupModal()}

      {/* ACTION LOADING */}

      {actionLoading && (
        <View style={styles.actionOverlay}>
          <ActivityIndicator
            size="large"
            color={C.primary}
          />
        </View>
      )}
    </View>
  );
}