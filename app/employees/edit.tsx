/**
 * LIFE'S ART STAFF
 * EDIT EMPLOYEE SCREEN
 *
 * File: app/employees/edit.tsx
 *
 * ThemeContext: Light / Dark
 * Dark background: #000000
 * Dark cards: #111111
 *
 * Features:
 * - Load employee by ID
 * - Pre-filled employee information
 * - Edit first name / last name
 * - Edit phone / email
 * - Edit position / department
 * - Display existing photo
 * - Capture new photo with front camera
 * - Preserve employee code
 * - Preserve QR Code
 * - Preserve facial template
 * - SQLite update
 * - Custom popup modal (no native Alert)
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
  TextInput,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  ActivityIndicator,
  StatusBar,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useLocalSearchParams,
  useRouter,
  useFocusEffect,
} from 'expo-router';

import {
  CameraView,
  useCameraPermissions,
} from 'expo-camera';

import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../../contexts/ThemeContext';

import {
  getEmployeeById,
  updateEmployee,
} from '../../services/employee';

import type { Employee } from '../../models/Employee';

// ======================================================
// TYPES
// ======================================================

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

const isValidEmail = (email: string) => {
  if (!email.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
};

// ======================================================
// DYNAMIC COLORS
// ======================================================

const createStyles = (C: {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  background: string;
  card: string;
  surface: string;
  text: string;
  secondary: string;
  border: string;
  success: string;
  danger: string;
  successSoft: string;
  dangerSoft: string;
  input: string;
  overlay: string;
}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },

    scrollContent: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 48,
    },

    // HEADER
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 20,
      paddingTop: 2,
    },

    backButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    headerTitleContainer: {
      flex: 1,
      marginLeft: 12,
    },

    headerTitle: {
      fontSize: 19,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.2,
    },

    headerSubtitle: {
      fontSize: 12,
      color: C.secondary,
      marginTop: 2,
      fontWeight: '500',
    },

    // PROFILE PHOTO
    photoCard: {
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 24,
      padding: 20,
      alignItems: 'center',
      marginBottom: 20,
    },

    photoWrapper: {
      width: 108,
      height: 108,
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    photo: {
      width: '100%',
      height: '100%',
    },

    photoInitials: {
      fontSize: 32,
      fontWeight: '700',
      color: C.primaryDark,
    },

    photoButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: C.primary,
      borderRadius: 999,
      paddingHorizontal: 18,
      paddingVertical: 11,
      marginTop: 14,
    },

    photoButtonText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: '#171717',
    },

    photoHint: {
      fontSize: 11.5,
      color: C.secondary,
      marginTop: 9,
      textAlign: 'center',
    },

    // SECTION
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      marginBottom: 11,
      paddingHorizontal: 2,
    },

    sectionBar: {
      width: 4,
      height: 18,
      borderRadius: 999,
      backgroundColor: C.primary,
    },

    sectionTitle: {
      fontSize: 15.5,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.2,
    },

    sectionCard: {
      backgroundColor: C.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: C.border,
      padding: 16,
      marginBottom: 18,
    },

    // INPUTS (CLEAN, NO ICON)
    inputRow: {
      flexDirection: 'row',
      gap: 10,
      alignItems: 'flex-start',
    },

    inputColumn: {
      flex: 1,
      minWidth: 0,
    },

    fieldContainer: {
      marginBottom: 14,
    },

    fieldLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: C.secondary,
      marginBottom: 7,
    },

    required: {
      color: C.danger,
    },

    input: {
      minHeight: 48,
      backgroundColor: C.input,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 14,
      color: C.text,
      fontSize: 14,
      paddingVertical: 10,
    },

    // EMPLOYEE CODE
    codeContainer: {
      backgroundColor: C.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: C.border,
      padding: 14,
      marginBottom: 16,
    },

    codeLabel: {
      fontSize: 10.5,
      color: C.secondary,
      fontWeight: '700',
      letterSpacing: 0.6,
      marginBottom: 4,
    },

    codeValue: {
      fontSize: 14.5,
      fontWeight: '700',
      color: C.text,
    },

    codeHint: {
      fontSize: 11,
      color: C.secondary,
      marginTop: 4,
    },

    // NOTICE
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: C.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: C.border,
      padding: 14,
      gap: 10,
      marginBottom: 20,
    },

    noticeText: {
      flex: 1,
      fontSize: 11.5,
      color: C.secondary,
      lineHeight: 18,
    },

    // BUTTONS
    buttons: {
      flexDirection: 'row',
      gap: 10,
    },

    cancelButton: {
      flex: 1,
      height: 52,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.card,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 7,
    },

    cancelText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: C.text,
    },

    saveButton: {
      flex: 1.4,
      height: 52,
      borderRadius: 999,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 8,
    },

    saveText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: '#171717',
    },

    // LOADING
    loadingContainer: {
      flex: 1,
      backgroundColor: C.background,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 25,
    },

    loadingText: {
      fontSize: 13.5,
      color: C.secondary,
      marginTop: 12,
      fontWeight: '500',
    },

    // CAMERA MODAL
    cameraContainer: {
      flex: 1,
      backgroundColor: '#000000',
    },

    camera: {
      flex: 1,
    },

    cameraHeader: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      zIndex: 5,
    },

    cameraClose: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: 'rgba(0,0,0,0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    cameraTitle: {
      color: '#FFFFFF',
      fontSize: 15.5,
      fontWeight: '700',
    },

    cameraFooter: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },

    captureButton: {
      width: 74,
      height: 74,
      borderRadius: 37,
      borderWidth: 5,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.22)',
    },

    captureInner: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: '#FFFFFF',
    },

    cameraHint: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '600',
      marginTop: 14,
      textAlign: 'center',
    },

    permissionContainer: {
      flex: 1,
      backgroundColor: '#000000',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 25,
    },

    permissionTitle: {
      fontSize: 18,
      color: '#FFFFFF',
      fontWeight: '700',
      marginTop: 16,
      textAlign: 'center',
    },

    permissionText: {
      color: '#BBBBBB',
      fontSize: 13,
      textAlign: 'center',
      lineHeight: 20,
      marginTop: 8,
      marginBottom: 20,
    },

    permissionButton: {
      backgroundColor: C.primary,
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 999,
    },

    permissionButtonText: {
      color: '#171717',
      fontWeight: '700',
      fontSize: 13.5,
    },

    cameraCancelButton: {
      marginTop: 12,
      padding: 10,
    },

    cameraCancelText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '600',
    },

    // CUSTOM POPUP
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
      borderRadius: 26,
      padding: 24,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
    },

    popupIconBox: {
      width: 64,
      height: 64,
      borderRadius: 32,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },

    popupTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: C.text,
      textAlign: 'center',
      marginBottom: 8,
    },

    popupMessage: {
      fontSize: 13.5,
      lineHeight: 20,
      color: C.secondary,
      textAlign: 'center',
      marginBottom: 22,
    },

    popupButtons: {
      flexDirection: 'row',
      width: '100%',
      gap: 10,
    },

    popupCancelButton: {
      flex: 1,
      height: 48,
      borderRadius: 999,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    popupConfirmButton: {
      flex: 1,
      height: 48,
      borderRadius: 999,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    popupCancelText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: C.text,
    },

    popupConfirmText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: '#171717',
    },
  });

// ======================================================
// MAIN SCREEN
// ======================================================

export default function EmployeeEditScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{
    id?: string | string[];
  }>();

  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const employeeId = Number(rawId);

  const { isDark, colors } = useTheme();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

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
      border: isDark ? '#292929' : '#EAECF0',
      success: colors.success,
      successSoft: isDark ? '#123B2B' : '#E8F7EF',
      danger: colors.danger,
      dangerSoft: isDark ? '#3A1717' : '#FDECEC',
      input: isDark ? '#161616' : '#FFFFFF',
      overlay: 'rgba(0,0,0,0.75)',
    }),
    [isDark, colors],
  );

  const styles = useMemo(() => createStyles(C), [C]);

  const popupAppearance = useMemo(
    () => ({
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
    }),
    [isDark, C.primaryDark, C.primarySoft],
  );

  // STATES
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [position, setPosition] = useState('');
  const [department, setDepartment] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const [cameraVisible, setCameraVisible] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);

  const [popup, setPopup] = useState<PopupState>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
    confirmText: 'OK',
    cancelText: 'Annuler',
    showCancel: false,
  });

  const cameraRef = useRef<CameraView>(null);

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
    if (callback) await callback();
  };

  // LOAD EMPLOYEE
  const loadEmployee = useCallback(async () => {
    if (!rawId || !Number.isInteger(employeeId) || employeeId <= 0) {
      setLoading(false);
      showPopup('error', 'Erreur', 'Identifiant employé invalide.', {
        onConfirm: () => router.back(),
      });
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
      setFirstName(result.first_name ?? '');
      setLastName(result.last_name ?? '');
      setPhone(result.phone ?? '');
      setEmail(result.email ?? '');
      setPosition(result.position ?? '');
      setDepartment(result.department ?? '');
      setPhotoUri(result.photo_uri ?? null);
    } catch (error) {
      console.error('[EDIT EMPLOYEE] LOAD ERROR:', error);
      showPopup(
        'error',
        'Erreur',
        'Impossible de charger les informations du salarié.',
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId, rawId, router]);

  useFocusEffect(
    useCallback(() => {
      void loadEmployee();
    }, [loadEmployee]),
  );

  const initials = useMemo(() => {
    const first = firstName.trim().charAt(0);
    const last = lastName.trim().charAt(0);
    return `${first}${last}`.toUpperCase() || 'EM';
  }, [firstName, lastName]);

  // CAMERA
  const openCamera = async () => {
    try {
      if (!cameraPermission?.granted) {
        const permission = await requestCameraPermission();
        if (!permission.granted) {
          showPopup(
            'warning',
            'Permission caméra',
            "L'accès à la caméra est nécessaire pour modifier la photo de l'employé.",
          );
          return;
        }
      }

      setCameraReady(false);
      setCameraVisible(true);
    } catch (error) {
      console.error('[EDIT EMPLOYEE] CAMERA PERMISSION:', error);
      showPopup('error', 'Erreur', "Impossible d'ouvrir l'autorisation caméra.");
    }
  };

  const takePhoto = async () => {
    if (!cameraRef.current || !cameraReady) return;

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });

      if (!photo?.uri) {
        showPopup('error', 'Erreur', 'Impossible de capturer la photo.');
        return;
      }

      setPhotoUri(photo.uri);
      setCameraVisible(false);
      setCameraReady(false);
    } catch (error) {
      console.error('[EDIT EMPLOYEE] PHOTO ERROR:', error);
      showPopup('error', 'Erreur', 'La capture de la photo a échoué.');
    }
  };

  // VALIDATION
  const validateForm = () => {
    if (!firstName.trim()) {
      showPopup('warning', 'Champ obligatoire', 'Veuillez saisir le prénom du salarié.');
      return false;
    }
    if (!lastName.trim()) {
      showPopup('warning', 'Champ obligatoire', 'Veuillez saisir le nom du salarié.');
      return false;
    }
    if (!position.trim()) {
      showPopup('warning', 'Champ obligatoire', 'Veuillez saisir le poste occupé.');
      return false;
    }
    if (!phone.trim()) {
      showPopup('warning', 'Champ obligatoire', 'Veuillez saisir le numéro de téléphone.');
      return false;
    }
    if (!isValidEmail(email)) {
      showPopup(
        'warning',
        'Adresse e-mail invalide',
        'Veuillez vérifier le format de votre adresse e-mail.',
      );
      return false;
    }
    return true;
  };

  // SAVE
  const handleSave = async () => {
    if (!employee || saving) return;
    if (!validateForm()) return;

    try {
      setSaving(true);
      await updateEmployee(employeeId, {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        position: position.trim(),
        department: department.trim(),
        photo_uri: photoUri,
      });

      showPopup(
        'success',
        'Modification réussie',
        'Les informations du salarié ont été mises à jour.',
        {
          onConfirm: () => router.back(),
        },
      );
    } catch (error) {
      console.error('[EDIT EMPLOYEE] SAVE ERROR:', error);
      showPopup(
        'error',
        'Erreur',
        'Impossible de modifier les informations du salarié.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (saving) return;
    router.back();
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
              style={[
                styles.popupIconBox,
                { backgroundColor: appearance.background },
              ]}
            >
              <Ionicons
                name={appearance.icon}
                size={34}
                color={appearance.color}
              />
            </View>

            <Text style={styles.popupTitle}>{popup.title}</Text>
            <Text style={styles.popupMessage}>{popup.message}</Text>

            <View style={styles.popupButtons}>
              {popup.showCancel && (
                <Pressable style={styles.popupCancelButton} onPress={closePopup}>
                  <Text style={styles.popupCancelText}>{popup.cancelText}</Text>
                </Pressable>
              )}

              <Pressable
                style={styles.popupConfirmButton}
                onPress={handlePopupConfirm}
              >
                <Text style={styles.popupConfirmText}>{popup.confirmText}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderField = ({
    label,
    value,
    onChangeText,
    placeholder,
    required = true,
    keyboardType = 'default',
    autoCapitalize = 'sentences',
    editable = true,
  }: {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    placeholder: string;
    required?: boolean;
    keyboardType?: 'default' | 'email-address' | 'phone-pad';
    autoCapitalize?: 'none' | 'sentences' | 'words';
    editable?: boolean;
  }) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>
        {label}
        {required && <Text style={styles.required}> *</Text>}
      </Text>

      <TextInput
        style={[styles.input, !editable && { opacity: 0.65 }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.secondary}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        editable={editable && !saving}
        returnKeyType="next"
      />
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer} edges={['top', 'bottom']}>
        <StatusBar
          backgroundColor={C.background}
          barStyle={isDark ? 'light-content' : 'dark-content'}
        />
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={styles.loadingText}>Chargement des informations...</Text>
        {renderPopupModal()}
      </SafeAreaView>
    );
  }

  if (!employee) {
    return (
      <SafeAreaView style={styles.loadingContainer} edges={['top', 'bottom']}>
        <StatusBar
          backgroundColor={C.background}
          barStyle={isDark ? 'light-content' : 'dark-content'}
        />
        <Ionicons name="person-outline" size={52} color={C.secondary} />
        <Text
          style={{
            color: C.text,
            fontSize: 18,
            fontWeight: '700',
            marginTop: 14,
          }}
        >
          Salarié introuvable
        </Text>
        <Pressable style={styles.photoButton} onPress={() => router.back()}>
          <Text style={styles.photoButtonText}>Retour</Text>
        </Pressable>
        {renderPopupModal()}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar
        backgroundColor={C.background}
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 32 },
          ]}
        >
          {/* HEADER */}
          <View style={styles.header}>
            <Pressable
              style={styles.backButton}
              onPress={handleCancel}
              disabled={saving}
              accessibilityLabel="Retour"
            >
              <Ionicons name="arrow-back" size={21} color={C.text} />
            </Pressable>

            <View style={styles.headerTitleContainer}>
              <Text style={styles.headerTitle}>Modifier l&apos;employé</Text>
              <Text style={styles.headerSubtitle}>
                Mise à jour des informations
              </Text>
            </View>
          </View>

          {/* PHOTO */}
          <View style={styles.photoCard}>
            <View style={styles.photoWrapper}>
              {photoUri ? (
                <Image
                  source={{ uri: photoUri }}
                  style={styles.photo}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.photoInitials}>{initials}</Text>
              )}
            </View>

            <Pressable
              style={styles.photoButton}
              onPress={openCamera}
              disabled={saving}
            >
              <Ionicons name="camera-outline" size={18} color="#171717" />
              <Text style={styles.photoButtonText}>Modifier la photo</Text>
            </Pressable>

            <Text style={styles.photoHint}>
              Prenez une nouvelle photo avec la caméra avant.
            </Text>
          </View>

          {/* PERSONAL INFORMATION */}
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionBar} />
            <Text style={styles.sectionTitle}>Informations personnelles</Text>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.codeContainer}>
              <Text style={styles.codeLabel}>MATRICULE EMPLOYÉ</Text>
              <Text style={styles.codeValue}>
                {employee.employee_code || 'N/A'}
              </Text>
              <Text style={styles.codeHint}>
                Le matricule ne peut pas être modifié ici.
              </Text>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                {renderField({
                  label: 'Prénom',
                  value: firstName,
                  onChangeText: setFirstName,
                  placeholder: 'Entrer le prénom',
                })}
              </View>

              <View style={styles.inputColumn}>
                {renderField({
                  label: 'Nom',
                  value: lastName,
                  onChangeText: setLastName,
                  placeholder: 'Entrer le nom',
                })}
              </View>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                {renderField({
                  label: 'Téléphone',
                  value: phone,
                  onChangeText: setPhone,
                  placeholder: 'Téléphone',
                  keyboardType: 'phone-pad',
                })}
              </View>

              <View style={styles.inputColumn}>
                {renderField({
                  label: 'Adresse e-mail',
                  value: email,
                  onChangeText: setEmail,
                  placeholder: 'exemple@email.com',
                  keyboardType: 'email-address',
                  autoCapitalize: 'none',
                })}
              </View>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                {renderField({
                  label: 'Poste occupé',
                  value: position,
                  onChangeText: setPosition,
                  placeholder: 'Ex : Responsable...',
                })}
              </View>

              <View style={styles.inputColumn}>
                {renderField({
                  label: 'Département',
                  value: department,
                  onChangeText: setDepartment,
                  placeholder: 'Département',
                  required: false,
                })}
              </View>
            </View>
          </View>

          {/* NOTICE */}
          <View style={styles.notice}>
            <Ionicons
              name="shield-checkmark-outline"
              size={20}
              color={C.primaryDark}
            />
            <Text style={styles.noticeText}>
              La modification de cette fiche conserve le matricule, le QR Code,
              le modèle de reconnaissance faciale et le statut actuel du salarié.
            </Text>
          </View>

          {/* ACTION BUTTONS */}
          <View style={styles.buttons}>
            <Pressable
              style={styles.cancelButton}
              onPress={handleCancel}
              disabled={saving}
            >
              <Ionicons name="close-outline" size={19} color={C.text} />
              <Text style={styles.cancelText}>Annuler</Text>
            </Pressable>

            <Pressable
              style={[styles.saveButton, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#171717" />
              ) : (
                <Ionicons name="save-outline" size={19} color="#171717" />
              )}
              <Text style={styles.saveText}>
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* CAMERA MODAL */}
      <Modal
        visible={cameraVisible}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => {
          setCameraVisible(false);
          setCameraReady(false);
        }}
      >
        <View style={styles.cameraContainer}>
          {cameraPermission?.granted ? (
            <>
              <CameraView
                ref={cameraRef}
                style={styles.camera}
                facing="front"
                mode="picture"
                onCameraReady={() => setCameraReady(true)}
              />

              <View
                style={[
                  styles.cameraHeader,
                  { top: Math.max(insets.top, 16) + 8 },
                ]}
              >
                <Pressable
                  style={styles.cameraClose}
                  onPress={() => {
                    setCameraVisible(false);
                    setCameraReady(false);
                  }}
                >
                  <Ionicons name="close" size={24} color="#FFFFFF" />
                </Pressable>

                <Text style={styles.cameraTitle}>Nouvelle photo</Text>
                <View style={{ width: 44 }} />
              </View>

              <View
                style={[
                  styles.cameraFooter,
                  { bottom: Math.max(insets.bottom, 16) + 18 },
                ]}
              >
                <Pressable
                  style={[
                    styles.captureButton,
                    !cameraReady && { opacity: 0.5 },
                  ]}
                  onPress={takePhoto}
                  disabled={!cameraReady}
                >
                  <View style={styles.captureInner} />
                </Pressable>

                <Text style={styles.cameraHint}>
                  Placez votre visage au centre
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.permissionContainer}>
              <Ionicons name="camera-outline" size={52} color={C.primary} />
              <Text style={styles.permissionTitle}>
                Autorisation caméra requise
              </Text>
              <Text style={styles.permissionText}>
                Autorisez l&apos;accès à la caméra pour prendre une nouvelle photo
                de l&apos;employé.
              </Text>

              <Pressable
                style={styles.permissionButton}
                onPress={async () => {
                  const result = await requestCameraPermission();
                  if (!result.granted) {
                    showPopup(
                      'error',
                      'Permission refusée',
                      'Veuillez autoriser la caméra dans les paramètres du téléphone.',
                    );
                  }
                }}
              >
                <Text style={styles.permissionButtonText}>
                  Autoriser la caméra
                </Text>
              </Pressable>

              <Pressable
                style={styles.cameraCancelButton}
                onPress={() => setCameraVisible(false)}
              >
                <Text style={styles.cameraCancelText}>Annuler</Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>

      {renderPopupModal()}
    </SafeAreaView>
  );
}