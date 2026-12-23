/**
 * LIFE'S ART STAFF
 * AJOUTER UN EMPLOYÉ
 *
 * Clean / Minimal UI (Refined)
 * - ThemeContext Light / Dark
 * - SQLite offline
 * - Génération automatique du code employé
 * - QR Code
 * - ML Kit Face Detection
 * - MobileFaceNet (128-dim embedding)
 * - Caméra frontale et dorsale
 * - Popups personnalisés en français
 */

import React, { useMemo, useRef, useState } from 'react';

import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { useTheme } from '../../contexts/ThemeContext';
import { useFaceDetector } from '../../hooks/useFaceDetector';

import { getDatabase } from '../../database';
import { createEmployee } from '../../database/employees';
import { saveFaceTemplate } from '../../database/facialTemplates';

import { detectFaces } from '../../services/faceDetection';
import { generateFaceEmbedding } from '../../services/faceEmbedding';
import { FACE_EMBEDDING_SIZE } from '../../services/faceComparison';
import { generateEmployeeQRCode } from '../../services/qrCodeService';

/* =========================================================
   TYPES
========================================================= */

type EmployeeForm = {
  firstName: string;
  lastName: string;
  position: string;
  department: string;
  phone: string;
  email: string;
};

type CameraFacing = 'front' | 'back';

type PopupType = 'success' | 'error' | 'warning' | 'confirm';

type PopupState = {
  visible: boolean;
  type: PopupType;
  title: string;
  message: string;
  confirmText: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
};

type AddEmployeeColors = {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  background: string;
  card: string;
  surface: string;
  text: string;
  secondary: string;
  border: string;
  danger: string;
  dangerLight: string;
  green: string;
  greenLight: string;
  input: string;
  dark: string;
  placeholder: string;
  cameraBackground: string;
  cameraSurface: string;
  cameraText: string;
  popupOverlay: string;
  popupBackground: string;
};

const INITIAL_FORM: EmployeeForm = {
  firstName: '',
  lastName: '',
  position: '',
  department: '',
  phone: '',
  email: '',
};

const INITIAL_POPUP: PopupState = {
  visible: false,
  type: 'warning',
  title: '',
  message: '',
  confirmText: 'Compris',
};

/* =========================================================
   DYNAMIC COLORS
========================================================= */

const createColors = (
  isDark: boolean,
  themeColors: {
    primary: string;
    primaryDark: string;
    background: string;
    card: string;
    surface: string;
    text: string;
    secondary: string;
    border: string;
    danger: string;
    success: string;
    input: string;
  },
): AddEmployeeColors => ({
  primary: themeColors.primary,
  primaryDark: themeColors.primaryDark,
  primaryLight: isDark ? '#2A2310' : '#FEF6DC',
  background: isDark ? '#000000' : '#F4F5F7',
  card: isDark ? '#111111' : '#FFFFFF',
  surface: isDark ? '#1B1B1E' : '#F2F4F7',
  text: isDark ? '#FFFFFF' : '#101828',
  secondary: isDark ? '#A1A1AA' : '#667085',
  border: isDark ? '#26262B' : '#E4E7EC',
  danger: isDark ? '#FF7378' : '#D92D20',
  dangerLight: isDark ? '#331517' : '#FEF3F2',
  green: isDark ? '#45D49A' : '#12B76A',
  greenLight: isDark ? '#113326' : '#ECFDF3',
  input: isDark ? '#161619' : '#F9FAFB',
  dark: '#111111',
  placeholder: isDark ? '#71717A' : '#98A2B3',
  cameraBackground: 'transparent',
  cameraSurface: 'rgba(14, 14, 16, 0.55)',
  cameraText: '#FFFFFF',
  popupOverlay: 'rgba(0,0,0,0.68)',
  popupBackground: isDark ? '#141417' : '#FFFFFF',
});

/* =========================================================
   DYNAMIC STYLES
========================================================= */

const createStyles = (C: AddEmployeeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: C.background,
    },

    container: {
      flex: 1,
      backgroundColor: C.background,
    },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: C.card,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },

    backButton: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    headerTextContainer: {
      flex: 1,
      marginLeft: 14,
    },

    headerTitle: {
      fontSize: 19,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.3,
    },

    headerSubtitle: {
      fontSize: 12,
      color: C.secondary,
      marginTop: 2,
      fontWeight: '500',
    },

    scrollView: {
      flex: 1,
    },

    scrollContent: {
      padding: 16,
      paddingBottom: 40,
    },

    introCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      backgroundColor: C.card,
      borderRadius: 20,
      padding: 16,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: C.border,
    },

    introIconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: C.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },

    introTextWrap: {
      flex: 1,
    },

    introTitle: {
      color: C.text,
      fontSize: 14.5,
      fontWeight: '700',
      letterSpacing: -0.2,
    },

    introDescription: {
      color: C.secondary,
      fontSize: 12.5,
      lineHeight: 18,
      marginTop: 3,
    },

    card: {
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 18,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: C.border,
    },

    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
      gap: 10,
    },

    sectionHeading: {
      flex: 1,
    },

    sectionTitle: {
      color: C.text,
      fontSize: 14.5,
      fontWeight: '700',
      letterSpacing: -0.2,
    },

    sectionSubtitle: {
      color: C.secondary,
      fontSize: 12,
      marginTop: 2,
    },

    optionalBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },

    optionalText: {
      color: C.secondary,
      fontSize: 11,
      fontWeight: '700',
    },

    photoContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },

    photoPreview: {
      width: 108,
      height: 108,
      borderRadius: 22,
      overflow: 'hidden',
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },

    employeePhoto: {
      width: '100%',
      height: '100%',
    },

    photoPlaceholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
    },

    photoPlaceholderText: {
      color: C.secondary,
      fontSize: 11,
      marginTop: 6,
      fontWeight: '500',
    },

    photoActions: {
      flex: 1,
      gap: 10,
    },

    cameraButton: {
      minHeight: 46,
      borderRadius: 14,
      backgroundColor: C.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
      gap: 8,
    },

    cameraButtonText: {
      color: C.dark,
      fontSize: 13,
      fontWeight: '700',
    },

    removePhotoButton: {
      minHeight: 40,
      borderRadius: 12,
      backgroundColor: C.dangerLight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },

    removePhotoText: {
      color: C.danger,
      fontSize: 12.5,
      fontWeight: '700',
    },

    faceStatus: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 14,
      marginTop: 14,
      gap: 9,
    },

    faceStatusActive: {
      backgroundColor: C.greenLight,
    },

    faceStatusInactive: {
      backgroundColor: C.surface,
    },

    faceStatusText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 17,
      color: C.text,
      fontWeight: '500',
    },

    inputRow: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'flex-start',
    },

    inputColumn: {
      flex: 1,
      minWidth: 0,
    },

    inputGroup: {
      marginBottom: 14,
    },

    label: {
      color: C.text,
      fontSize: 12.5,
      fontWeight: '600',
      marginBottom: 7,
    },

    required: {
      color: C.danger,
    },

    inputWrapper: {
      minHeight: 50,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.input,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 14,
      paddingHorizontal: 14,
    },

    input: {
      flex: 1,
      minHeight: 48,
      color: C.text,
      fontSize: 14,
      paddingVertical: 10,
    },

    separator: {
      height: 1,
      backgroundColor: C.border,
      marginVertical: 16,
    },

    requiredNote: {
      fontSize: 11.5,
      color: C.secondary,
      marginTop: 2,
    },

    processingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      backgroundColor: C.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: C.primary,
      marginBottom: 14,
    },

    processingText: {
      flex: 1,
      fontSize: 12.5,
      color: C.text,
      fontWeight: '600',
    },

    saveButton: {
      minHeight: 54,
      borderRadius: 16,
      backgroundColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 9,
      marginTop: 4,
    },

    saveButtonText: {
      color: C.dark,
      fontSize: 15,
      fontWeight: '700',
    },

    disabledButton: {
      opacity: 0.55,
    },

    cancelButton: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },

    cancelButtonText: {
      color: C.secondary,
      fontSize: 13.5,
      fontWeight: '600',
    },

    /* CAMERA (TRANSPARENT OVERLAY) */

    cameraScreen: {
      flex: 1,
      backgroundColor: C.cameraBackground,
    },

    camera: {
      ...StyleSheet.absoluteFillObject,
      width: '100%',
      height: '100%',
      backgroundColor: 'transparent',
    },

    cameraHeader: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 3,
      paddingTop: 44,
      paddingBottom: 12,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: 'rgba(0, 0, 0, 0.35)',
    },

    cameraBackButton: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    cameraHeaderTitleContainer: {
      flex: 1,
      alignItems: 'center',
    },

    cameraHeaderTitle: {
      color: C.cameraText,
      fontSize: 16,
      fontWeight: '700',
    },

    cameraHeaderSubtitle: {
      color: C.primary,
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
    },

    cameraSwitchButton: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    centerOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
      zIndex: 2,
    },

    faceGuideOval: {
      width: 230,
      height: 300,
      borderRadius: 120,
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.75)',
      backgroundColor: 'transparent',
    },

    cameraFooter: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      zIndex: 3,
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 32,
      backgroundColor: C.cameraSurface,
      borderTopWidth: 1,
      borderTopColor: 'rgba(255,255,255,0.14)',
    },

    cameraInstructionContainer: {
      marginBottom: 16,
    },

    cameraFooterText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      lineHeight: 18,
      textAlign: 'center',
    },

    captureButton: {
      minHeight: 56,
      borderRadius: 16,
      backgroundColor: C.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },

    captureButtonText: {
      color: C.dark,
      fontSize: 15,
      fontWeight: '700',
    },

    /* CUSTOM POPUP */

    popupOverlay: {
      flex: 1,
      backgroundColor: C.popupOverlay,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },

    popupCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: C.popupBackground,
      borderRadius: 24,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: C.border,
    },

    popupIconContainer: {
      width: 64,
      height: 64,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },

    popupTitle: {
      color: C.text,
      fontSize: 18,
      fontWeight: '700',
      textAlign: 'center',
      marginBottom: 8,
    },

    popupMessage: {
      color: C.secondary,
      fontSize: 13.5,
      lineHeight: 20,
      textAlign: 'center',
      marginBottom: 22,
    },

    popupButtons: {
      width: '100%',
      flexDirection: 'row',
      gap: 10,
    },

    popupButton: {
      flex: 1,
      minHeight: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 7,
      paddingHorizontal: 12,
    },

    popupPrimaryButton: {
      backgroundColor: C.primary,
    },

    popupDangerButton: {
      backgroundColor: C.danger,
    },

    popupSecondaryButton: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },

    popupPrimaryText: {
      color: C.dark,
      fontSize: 13.5,
      fontWeight: '700',
    },

    popupDangerText: {
      color: '#FFFFFF',
      fontSize: 13.5,
      fontWeight: '700',
    },

    popupSecondaryText: {
      color: C.text,
      fontSize: 13.5,
      fontWeight: '600',
    },
  });

/* =========================================================
   SCREEN
========================================================= */

export default function AddEmployeeScreen() {
  const router = useRouter();
  const cameraRef = useRef<CameraView>(null);
  const faceDetector = useFaceDetector();
  const { isDark, colors } = useTheme();

  const C = useMemo(() => createColors(isDark, colors), [isDark, colors]);
  const styles = useMemo(() => createStyles(C), [C]);

  const [form, setForm] = useState<EmployeeForm>(INITIAL_FORM);
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [faceProcessing, setFaceProcessing] = useState(false);

  const [cameraVisible, setCameraVisible] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('front');

  const [permission, requestPermission] = useCameraPermissions();
  const [popup, setPopup] = useState<PopupState>(INITIAL_POPUP);

  /* =====================================================
     CUSTOM POPUP FUNCTIONS
  ===================================================== */

  const closePopup = () => setPopup(INITIAL_POPUP);

  const showPopup = (
    type: PopupType,
    title: string,
    message: string,
    options?: {
      confirmText?: string;
      cancelText?: string;
      onConfirm?: () => void;
      onCancel?: () => void;
    },
  ) => {
    setPopup({
      visible: true,
      type,
      title,
      message,
      confirmText: options?.confirmText || 'Compris',
      cancelText: options?.cancelText,
      onConfirm: options?.onConfirm,
      onCancel: options?.onCancel,
    });
  };

  const handlePopupConfirm = () => {
    const action = popup.onConfirm;
    closePopup();
    action?.();
  };

  const handlePopupCancel = () => {
    const action = popup.onCancel;
    closePopup();
    action?.();
  };

  const getPopupIcon = () => {
    switch (popup.type) {
      case 'success':
        return 'checkmark-circle';
      case 'error':
        return 'close-circle';
      case 'confirm':
        return 'help-circle';
      default:
        return 'information-circle';
    }
  };

  const getPopupIconColor = () => {
    switch (popup.type) {
      case 'success':
        return C.green;
      case 'error':
        return C.danger;
      default:
        return C.primaryDark;
    }
  };

  const getPopupIconBackground = () => {
    switch (popup.type) {
      case 'success':
        return C.greenLight;
      case 'error':
        return C.dangerLight;
      default:
        return C.primaryLight;
    }
  };

  /* =====================================================
     FORM & CAMERA
  ===================================================== */

  const updateField = (field: keyof EmployeeForm, value: string) => {
    setForm(previous => ({ ...previous, [field]: value }));
  };

  const toggleCamera = () => {
    if (cameraLoading) return;
    setCameraFacing(previous => (previous === 'front' ? 'back' : 'front'));
  };

  const openCamera = async () => {
    try {
      if (!permission?.granted) {
        const result = await requestPermission();
        if (!result.granted) {
          showPopup(
            'warning',
            'Autorisation nécessaire',
            "L'application a besoin d'accéder à la caméra pour prendre la photo de l'employé.",
          );
          return;
        }
      }
      setCameraFacing('front');
      setCameraVisible(true);
    } catch (error) {
      showPopup(
        'error',
        'Erreur de caméra',
        error instanceof Error ? error.message : "Impossible d'ouvrir la caméra.",
      );
    }
  };

  const takeEmployeePhoto = async () => {
    if (!cameraRef.current || cameraLoading) return;

    try {
      setCameraLoading(true);
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });

      if (!picture?.uri) {
        throw new Error("La photo n'a pas pu être récupérée.");
      }

      setPhotoUri(picture.uri);
      setCameraVisible(false);
    } catch (error) {
      showPopup(
        'error',
        'Erreur de caméra',
        error instanceof Error ? error.message : 'Impossible de prendre la photo.',
      );
    } finally {
      setCameraLoading(false);
    }
  };

  const removePhoto = () => {
    showPopup(
      'confirm',
      'Supprimer la photo',
      'Voulez-vous vraiment supprimer la photo de cet employé ?',
      {
        confirmText: 'Supprimer',
        cancelText: 'Annuler',
        onConfirm: () => setPhotoUri(null),
      },
    );
  };

  /* =====================================================
     VALIDATION & FACE TEMPLATE
  ===================================================== */

  const validateForm = (): boolean => {
    if (!form.firstName.trim()) {
      showPopup('warning', 'Information manquante', "Veuillez saisir le prénom de l'employé.");
      return false;
    }
    if (!form.lastName.trim()) {
      showPopup('warning', 'Information manquante', "Veuillez saisir le nom de l'employé.");
      return false;
    }
    if (!form.position.trim()) {
      showPopup('warning', 'Information manquante', "Veuillez saisir le poste ou la fonction de l'employé.");
      return false;
    }
    if (!form.phone.trim()) {
      showPopup('warning', 'Information manquante', 'Veuillez saisir le numéro de téléphone.');
      return false;
    }
    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      showPopup('warning', 'Adresse e-mail invalide', "Veuillez vérifier l'adresse e-mail saisie.");
      return false;
    }
    return true;
  };

  const prepareFaceTemplate = async (imageUri: string): Promise<number[]> => {
    if (Platform.OS === 'web') {
      throw new Error('La reconnaissance faciale ML Kit est disponible uniquement sur Android.');
    }
    if (!faceDetector) {
      throw new Error(
        'Le détecteur facial ML Kit est indisponible. Vérifiez FaceDetectionProvider et le build Android.',
      );
    }

    setFaceProcessing(true);

    try {
      const detection = await detectFaces(faceDetector, imageUri, {
        minFaceSize: 0.10,
        requireSingleFace: true,
      });

      if (!detection.success || detection.faces.length !== 1) {
        throw new Error(detection.message || 'Une seule personne doit être visible sur la photo.');
      }

      const detectedFace = detection.faces[0];
      const embedding = await generateFaceEmbedding(imageUri, detectedFace);

      if (
        !Array.isArray(embedding) ||
        embedding.length !== FACE_EMBEDDING_SIZE ||
        !embedding.every(value => Number.isFinite(value))
      ) {
        throw new Error(
          `Modèle facial invalide : ${embedding?.length ?? 0} valeurs reçues au lieu de ${FACE_EMBEDDING_SIZE}.`,
        );
      }

      return embedding;
    } catch (error) {
      console.error('[FaceRegistration]', error);
      throw new Error(
        error instanceof Error ? error.message : 'Impossible de créer le modèle facial.',
      );
    } finally {
      setFaceProcessing(false);
    }
  };

  const generateEmployeeCode = (): string => `EMP-${Date.now()}`;

  /* =====================================================
     SAVE EMPLOYEE
  ===================================================== */

  const handleSave = async () => {
    if (loading || faceProcessing) return;
    if (!validateForm()) return;

    let embedding: number[] | null = null;
    let createdEmployeeId: number | null = null;

    try {
      setLoading(true);

      if (photoUri && Platform.OS !== 'web') {
        embedding = await prepareFaceTemplate(photoUri);
      }

      const db = await getDatabase();
      const employeeCode = generateEmployeeCode();

      createdEmployeeId = await createEmployee({
        employee_code: employeeCode,
        first_name: form.firstName.trim(),
        last_name: form.lastName.trim(),
        position: form.position.trim(),
        department: form.department.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim().toLowerCase() || null,
        photo_uri: photoUri || null,
        qr_code: null,
        facial_template: null,
        status: 'active',
      });

      if (!Number.isInteger(createdEmployeeId) || createdEmployeeId <= 0) {
        throw new Error("L'identifiant de l'employé créé est invalide.");
      }

      const qrCodeString = await generateEmployeeQRCode(String(createdEmployeeId));
      if (typeof qrCodeString !== 'string' || !qrCodeString.trim()) {
        throw new Error('Impossible de générer le QR Code.');
      }

      await db.runAsync(
        `UPDATE employees
         SET qr_code = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        qrCodeString,
        createdEmployeeId,
      );

      if (embedding) {
        await saveFaceTemplate(createdEmployeeId, embedding);
      }

      const successMessage = embedding
        ? `Employé enregistré avec succès.\n\nCode : ${employeeCode}\nID : ${createdEmployeeId}\nQR Code : généré\nReconnaissance faciale : activée.`
        : `Employé enregistré avec succès.\n\nCode : ${employeeCode}\nID : ${createdEmployeeId}\nQR Code : généré.`;

      showPopup('success', 'Enregistrement réussi', successMessage, {
        confirmText: 'Compris',
        onConfirm: () => {
          setForm(INITIAL_FORM);
          setPhotoUri(null);
          router.back();
        },
      });
    } catch (error) {
      console.error('[AddEmployee] Erreur:', error);
      const message =
        error instanceof Error ? error.message : "Impossible d'enregistrer l'employé.";

      if (createdEmployeeId !== null) {
        showPopup(
          'warning',
          'Enregistrement partiel',
          `L'employé a été créé (ID : ${createdEmployeeId}), mais une étape suivante a échoué : ${message}.\n\nVérifiez son profil avant de réessayer.`,
        );
      } else {
        showPopup('error', "Échec de l'enregistrement", message);
      }
    } finally {
      setLoading(false);
    }
  };

  /* =====================================================
     INPUT FIELD
  ===================================================== */

  const renderInput = (
    label: string,
    field: keyof EmployeeForm,
    placeholder: string,
    options?: {
      keyboardType?: 'default' | 'phone-pad' | 'email-address';
      autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
      required?: boolean;
    },
  ) => (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>
        {label}
        {options?.required && <Text style={styles.required}> *</Text>}
      </Text>

      <View style={styles.inputWrapper}>
        <TextInput
          style={styles.input}
          value={form[field]}
          onChangeText={value => updateField(field, value)}
          placeholder={placeholder}
          placeholderTextColor={C.placeholder}
          keyboardType={options?.keyboardType || 'default'}
          autoCapitalize={options?.autoCapitalize || 'sentences'}
          autoCorrect={false}
          editable={!loading}
          returnKeyType="next"
        />
      </View>
    </View>
  );

  /* =====================================================
     RENDER
  ===================================================== */

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.background}
      />

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            disabled={loading}
          >
            <Ionicons name="arrow-back" size={20} color={C.text} />
          </TouchableOpacity>

          <View style={styles.headerTextContainer}>
            <Text style={styles.headerTitle}>Nouvel employé</Text>
            <Text style={styles.headerSubtitle}>Ajouter un membre de l&apos;équipe</Text>
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* INTRO */}
          <View style={styles.introCard}>
            <View style={styles.introIconBox}>
              <Ionicons name="person-add-outline" size={20} color={C.primaryDark} />
            </View>
            <View style={styles.introTextWrap}>
              <Text style={styles.introTitle}>Informations du personnel</Text>
              <Text style={styles.introDescription}>
                Remplissez les informations nécessaires pour enregistrer un nouvel employé avec son QR Code et sa biométrie.
              </Text>
            </View>
          </View>

          {/* PHOTO */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeading}>
                <Text style={styles.sectionTitle}>Photo et reconnaissance faciale</Text>
                <Text style={styles.sectionSubtitle}>Enregistrement biométrique facultatif</Text>
              </View>

              <View style={styles.optionalBadge}>
                <Text style={styles.optionalText}>Facultatif</Text>
              </View>
            </View>

            <View style={styles.photoContent}>
              <View style={styles.photoPreview}>
                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.employeePhoto}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Ionicons name="person-outline" size={34} color={C.placeholder} />
                    <Text style={styles.photoPlaceholderText}>Aucune photo</Text>
                  </View>
                )}
              </View>

              <View style={styles.photoActions}>
                <TouchableOpacity
                  style={styles.cameraButton}
                  onPress={openCamera}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <Ionicons name="camera-outline" size={18} color={C.dark} />
                  <Text style={styles.cameraButtonText}>
                    {photoUri ? 'Modifier la photo' : 'Prendre une photo'}
                  </Text>
                </TouchableOpacity>

                {photoUri && (
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={removePhoto}
                    disabled={loading}
                  >
                    <Ionicons name="trash-outline" size={16} color={C.danger} />
                    <Text style={styles.removePhotoText}>Supprimer</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <View
              style={[
                styles.faceStatus,
                photoUri ? styles.faceStatusActive : styles.faceStatusInactive,
              ]}
            >
              <Ionicons
                name={photoUri ? 'checkmark-circle' : 'information-circle-outline'}
                size={18}
                color={photoUri ? C.green : C.secondary}
              />
              <Text style={styles.faceStatusText}>
                {Platform.OS === 'web'
                  ? 'La photo sera enregistrée. La reconnaissance faciale ML Kit nécessite Android.'
                  : photoUri
                    ? "Le visage sera analysé lors de l'enregistrement."
                    : 'Prenez une photo nette du visage pour activer la reconnaissance faciale.'}
              </Text>
            </View>
          </View>

          {/* FORM CARD */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Informations personnelles</Text>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                {renderInput('Nom', 'lastName', 'Ex : Rakoto', {
                  autoCapitalize: 'words',
                  required: true,
                })}
              </View>
              <View style={styles.inputColumn}>
                {renderInput('Prénom(s)', 'firstName', 'Ex : Jean', {
                  autoCapitalize: 'words',
                  required: true,
                })}
              </View>
            </View>

            <View style={styles.separator} />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Informations professionnelles</Text>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                {renderInput('Poste / Fonction', 'position', 'Ex : Pâtissier', {
                  required: true,
                })}
              </View>
              <View style={styles.inputColumn}>
                {renderInput('Département', 'department', 'Ex : Production')}
              </View>
            </View>

            <View style={styles.separator} />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Coordonnées</Text>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputColumn}>
                {renderInput('Téléphone', 'phone', '034 00 000 00', {
                  keyboardType: 'phone-pad',
                  required: true,
                })}
              </View>
              <View style={styles.inputColumn}>
                {renderInput('E-mail', 'email', 'employe@email.com', {
                  keyboardType: 'email-address',
                  autoCapitalize: 'none',
                })}
              </View>
            </View>

            <Text style={styles.requiredNote}>
              * Les champs obligatoires doivent être remplis.
            </Text>
          </View>

          {/* FACE PROCESSING */}
          {faceProcessing && (
            <View style={styles.processingCard}>
              <ActivityIndicator color={C.primaryDark} size="small" />
              <Text style={styles.processingText}>
                Analyse du visage et génération du modèle facial...
              </Text>
            </View>
          )}

          {/* SAVE */}
          <TouchableOpacity
            style={[styles.saveButton, loading && styles.disabledButton]}
            onPress={handleSave}
            disabled={loading || faceProcessing}
            activeOpacity={0.85}
          >
            {loading ? (
              <>
                <ActivityIndicator color={C.dark} />
                <Text style={styles.saveButtonText}>
                  {faceProcessing ? 'Analyse faciale...' : 'Enregistrement...'}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color={C.dark} />
                <Text style={styles.saveButtonText}>Enregistrer l&apos;employé</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => router.back()}
            disabled={loading}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelButtonText}>Annuler</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* CAMERA MODAL */}
      <Modal
        visible={cameraVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setCameraVisible(false)}
      >
        <View style={styles.cameraScreen}>
          {cameraVisible && (
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing={cameraFacing}
              mode="picture"
            />
          )}

          <View pointerEvents="none" style={styles.centerOverlay}>
            <View style={styles.faceGuideOval} />
          </View>

          <View style={styles.cameraHeader}>
            <TouchableOpacity
              style={styles.cameraBackButton}
              onPress={() => setCameraVisible(false)}
              disabled={cameraLoading}
            >
              <Ionicons name="close" size={22} color={C.cameraText} />
            </TouchableOpacity>

            <View style={styles.cameraHeaderTitleContainer}>
              <Text style={styles.cameraHeaderTitle}>Photo de l&apos;employé</Text>
              <Text style={styles.cameraHeaderSubtitle}>
                {cameraFacing === 'front' ? 'Caméra frontale' : 'Caméra dorsale'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.cameraSwitchButton}
              onPress={toggleCamera}
              disabled={cameraLoading}
              activeOpacity={0.8}
            >
              <Ionicons name="camera-reverse-outline" size={22} color={C.cameraText} />
            </TouchableOpacity>
          </View>

          <View style={styles.cameraFooter}>
            <View style={styles.cameraInstructionContainer}>
              <Text style={styles.cameraFooterText}>
                Placez le visage au centre de l&apos;ovale. Assurez-vous qu&apos;il est bien éclairé, de face et entièrement visible.
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.captureButton, cameraLoading && styles.disabledButton]}
              onPress={takeEmployeePhoto}
              disabled={cameraLoading}
              activeOpacity={0.85}
            >
              {cameraLoading ? (
                <ActivityIndicator color={C.dark} />
              ) : (
                <>
                  <Ionicons name="radio-button-on" size={22} color={C.dark} />
                  <Text style={styles.captureButtonText}>Capturer la photo</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* CUSTOM POPUP */}
      <Modal
        visible={popup.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={popup.type === 'confirm' ? handlePopupCancel : closePopup}
      >
        <View style={styles.popupOverlay}>
          <View style={styles.popupCard}>
            <View
              style={[
                styles.popupIconContainer,
                { backgroundColor: getPopupIconBackground() },
              ]}
            >
              <Ionicons
                name={getPopupIcon() as any}
                size={34}
                color={getPopupIconColor()}
              />
            </View>

            <Text style={styles.popupTitle}>{popup.title}</Text>
            <Text style={styles.popupMessage}>{popup.message}</Text>

            <View style={styles.popupButtons}>
              {popup.type === 'confirm' && (
                <TouchableOpacity
                  style={[styles.popupButton, styles.popupSecondaryButton]}
                  onPress={handlePopupCancel}
                  activeOpacity={0.8}
                >
                  <Text style={styles.popupSecondaryText}>
                    {popup.cancelText || 'Annuler'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.popupButton,
                  popup.type === 'confirm'
                    ? styles.popupDangerButton
                    : styles.popupPrimaryButton,
                ]}
                onPress={handlePopupConfirm}
                activeOpacity={0.85}
              >
                {popup.type === 'confirm' ? (
                  <Ionicons name="trash-outline" size={17} color="#FFFFFF" />
                ) : (
                  <Ionicons name="checkmark" size={19} color={C.dark} />
                )}
                <Text
                  style={
                    popup.type === 'confirm'
                      ? styles.popupDangerText
                      : styles.popupPrimaryText
                  }
                >
                  {popup.confirmText}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}