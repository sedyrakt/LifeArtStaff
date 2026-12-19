/**
 * LIFE'S ART STAFF
 * FACIAL ATTENDANCE SCREEN
 *
 * File: app/attendance/facial.tsx
 *
 * RECOGNITION LOGIC PRESERVED
 * - Front camera only
 * - Consistent camera capture settings
 * - ML Kit face detection
 * - Liveness verification
 * - Frontal face validation
 * - MobileFaceNet 128D recognition
 * - Face matching diagnostics
 * - Offline attendance
 * - Guard against undefined registerAttendance result
 * - Custom modal popup for all errors
 * - Specific popup for unknown / unregistered employees
 * - Direct redirect to /(tabs)/history with faceSuccess=1 modal params
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Animated,
  Image,
  BackHandler,
  Easing,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  CameraView,
  useCameraPermissions,
} from 'expo-camera';

import * as Speech from 'expo-speech';

import { Stack, useRouter } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { SafeAreaView } from 'react-native-safe-area-context';

import { useFaceDetector } from '../../hooks/useFaceDetector';

import { detectFaces } from '../../services/faceDetection';

import { generateFaceEmbedding } from '../../services/faceEmbedding';

import {
  createLivenessState,
  updateLiveness,
  isLivenessVerified,
  LivenessState,
} from '../../services/faceLiveness';

import {
  FACE_EMBEDDING_SIZE,
  parseFaceTemplate,
  compareFaces,
  FACE_MATCH_THRESHOLD,
} from '../../services/faceComparison';

import { getActiveEmployees } from '../../database/employees';

import { registerAttendance } from '../../database/attendance';

/* =====================================================
   CONFIGURATION
===================================================== */

const COLORS = {
  primary: '#F4C542',
  dark: '#111827',
  white: '#FFFFFF',
  success: '#16A36A',
  danger: '#DC4545',
  laser: '#22FF88',
  laserSoft: 'rgba(34, 255, 136, 0.24)',
};

const FACE_FRAME_WIDTH = 256;
const FACE_FRAME_HEIGHT = 328;
const CORNER_SIZE = 34;
const CORNER_RADIUS = 20;

const LIVENESS_TIMEOUT_MS = 150000;
const LIVENESS_INTERVAL_MS = 250;

const SPEECH_LANGUAGE = 'fr-FR';
const SPEECH_RATE = 0.92;
const SPEECH_PITCH = 1.0;
const SPEECH_COOLDOWN_MS = 900;

const CAMERA_CAPTURE_QUALITY = 0.9;

const ATTENDANCE_COOLDOWN_MINUTES = 0;
const ALLOW_MIXED_METHODS = true;

const LIVENESS_CONFIG = {
  timeoutMs: LIVENESS_TIMEOUT_MS,
  eyeOpenThreshold: 0.55,
  eyeClosedThreshold: 0.35,
  headTurnThreshold: 9,
};

/* =====================================================
   TYPES
===================================================== */

type ScanStatus =
  | 'idle'
  | 'initializing'
  | 'liveness'
  | 'detecting'
  | 'recognizing'
  | 'saving'
  | 'success'
  | 'error';

type LivenessResult = {
  success: boolean;
  state: LivenessState;
};

type PopupType = 'success' | 'error' | 'warning';

type PopupState = {
  visible: boolean;
  type: PopupType;
  title: string;
  message: string;
  buttonText: string;
  action?: () => void;
};

/* =====================================================
   HELPERS
===================================================== */

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

/* =====================================================
   LIVENESS VERIFICATION
===================================================== */

async function verifyLiveness(params: {
  detector: any;
  captureFrame: () => Promise<string>;
  onInstruction: (message: string) => void;
  isActive: () => boolean;
}): Promise<LivenessResult> {
  const {
    detector,
    captureFrame,
    onInstruction,
    isActive,
  } = params;

  let state = createLivenessState();

  const startedAt = Date.now();
  const deadline = startedAt + LIVENESS_TIMEOUT_MS;

  let attempts = 0;
  let captureErrors = 0;
  let lastInstruction = '';

  const publishInstruction = (message: string) => {
    if (!message || message === lastInstruction) {
      return;
    }

    lastInstruction = message;
    onInstruction(message);
  };

  publishInstruction(
    'Regardez directement la caméra.',
  );

  while (Date.now() < deadline && isActive()) {
    attempts++;

    try {
      const uri = await captureFrame();

      if (!isActive()) {
        return {
          success: false,
          state,
        };
      }

      const detection = await detectFaces(
        detector,
        uri,
        {
          minFaceSize: 0.10,
          requireSingleFace: true,
        },
      );

      if (!isActive()) {
        return {
          success: false,
          state,
        };
      }

      if (
        !detection?.success ||
        !Array.isArray(detection.faces) ||
        detection.faces.length !== 1
      ) {
        publishInstruction(
          detection?.faces?.length > 1
            ? 'Une seule personne doit être devant la caméra.'
            : 'Placez votre visage devant la caméra.',
        );

        await sleep(LIVENESS_INTERVAL_MS);
        continue;
      }

      const previousAction = state.action;

      state = updateLiveness(
        state,
        detection.faces[0],
        LIVENESS_CONFIG,
      );

      publishInstruction(state.message);

      if (state.action !== previousAction) {
        console.log('[LIVENESS] Step changed:', {
          action: state.action,
          blink: state.blinkDetected,
          left: state.leftTurnDetected,
          right: state.rightTurnDetected,
          direction: state.firstTurnDirection,
          centerReturned: state.centerReturned,
          centerFrames: state.centerFrames,
        });
      }

      if (isLivenessVerified(state)) {
        console.log('[LIVENESS] VERIFIED:', {
          attempts,
          duration: Date.now() - startedAt,
          blink: state.blinkDetected,
          left: state.leftTurnDetected,
          right: state.rightTurnDetected,
          centerReturned: state.centerReturned,
        });

        return {
          success: true,
          state,
        };
      }

      if (state.action === 'FAILED') {
        return {
          success: false,
          state,
        };
      }
    } catch (error) {
      captureErrors++;

      console.warn(
        '[LIVENESS] Capture/detection error:',
        error,
      );

      if (captureErrors >= 8) {
        return {
          success: false,
          state: {
            ...state,
            action: 'FAILED',
            verified: false,
            message:
              'Impossible de lire correctement la caméra. Veuillez réessayer.',
          },
        };
      }
    }

    await sleep(LIVENESS_INTERVAL_MS);
  }

  if (!isActive()) {
    return {
      success: false,
      state,
    };
  }

  return {
    success: false,
    state: {
      ...state,
      action: 'FAILED',
      verified: false,
      message:
        'Temps écoulé. Suivez les instructions et recommencez la vérification.',
    },
  };
}

/* =====================================================
   MAIN SCREEN
===================================================== */

export default function FacialAttendanceScreen() {
  const router = useRouter();

  const cameraRef = useRef<CameraView>(null);
  const processingRef = useRef(false);
  const mountedRef = useRef(true);

  const laserAnimation = useRef(
    new Animated.Value(0),
  ).current;

  const laserPulse = useRef(
    new Animated.Value(0.75),
  ).current;

  const laserLoopRef =
    useRef<Animated.CompositeAnimation | null>(null);

  const pulseLoopRef =
    useRef<Animated.CompositeAnimation | null>(null);

  const lastSpokenMessageRef = useRef('');
  const lastSpeechTimeRef = useRef(0);
  const speechEnabledRef = useRef(true);

  const detector = useFaceDetector();

  const [permission, requestPermission] =
    useCameraPermissions();

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] =
    useState<string | null>(null);

  const [scanning, setScanning] = useState(false);

  const [status, setStatus] =
    useState<ScanStatus>('idle');

  const [message, setMessage] = useState(
    'Placez votre visage devant la caméra.',
  );

  const [instruction, setInstruction] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [employeePhotoUri, setEmployeePhotoUri] = useState<string | null>(null);

  /* ===================================================
     CUSTOM MODAL POPUP
  =================================================== */

  const [popup, setPopup] = useState<PopupState>({
    visible: false,
    type: 'warning',
    title: '',
    message: '',
    buttonText: 'Compris',
  });

  const showPopup = useCallback((
    type: PopupType,
    title: string,
    popupMessage: string,
    buttonText = 'Compris',
    action?: () => void,
  ) => {
    setPopup({
      visible: true,
      type,
      title,
      message: popupMessage,
      buttonText,
      action,
    });
  }, []);

  const closePopup = useCallback(() => {
    const action = popup.action;

    setPopup(previous => ({
      ...previous,
      visible: false,
      action: undefined,
    }));

    if (action) {
      action();
    }
  }, [popup.action]);

  /* ===================================================
     UNKNOWN EMPLOYEE POPUPS
     DISPLAY ONLY — NO RECOGNITION LOGIC CHANGES
  =================================================== */

  const showUnknownEmployeePopup = useCallback((
    title: string,
    popupMessage: string,
  ) => {
    if (!mountedRef.current) return;

    setStatus('error');
    setMessage(popupMessage);
    setInstruction('');

    Speech.stop().catch(() => {});

    showPopup(
      'warning',
      title,
      popupMessage,
      'Réessayer',
    );
  }, [showPopup]);

  /* ===================================================
     SPEECH
  =================================================== */

  const speakFrench = useCallback((text: string) => {
    if (
      !mountedRef.current ||
      !speechEnabledRef.current
    ) {
      return;
    }

    const cleanText = text
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) return;

    if (
      lastSpokenMessageRef.current === cleanText
    ) {
      return;
    }

    const now = Date.now();

    if (
      now - lastSpeechTimeRef.current <
      SPEECH_COOLDOWN_MS
    ) {
      return;
    }

    lastSpokenMessageRef.current = cleanText;
    lastSpeechTimeRef.current = now;

    Speech.stop()
      .then(() => {
        if (
          !mountedRef.current ||
          !speechEnabledRef.current
        ) {
          return;
        }

        Speech.speak(cleanText, {
          language: SPEECH_LANGUAGE,
          rate: SPEECH_RATE,
          pitch: SPEECH_PITCH,
          volume: 1,
        });
      })
      .catch(error => {
        console.warn('[SPEECH] Error:', error);
      });
  }, []);

  const announceInstruction = useCallback(
    (text: string) => {
      if (!mountedRef.current) return;

      setInstruction(text);
      speakFrench(text);
    },
    [speakFrench],
  );

  /* ===================================================
     LASER & FRAME THEME
  =================================================== */

  const frameAccentColor = useMemo(() => {
    if (status === 'success') return COLORS.success;
    if (status === 'error') return COLORS.danger;
    if (status === 'idle') return COLORS.primary;
    return COLORS.laser;
  }, [status]);

  const frameSubtleBorder = useMemo(() => {
    if (status === 'success') return 'rgba(22, 163, 106, 0.22)';
    if (status === 'error') return 'rgba(220, 69, 69, 0.24)';
    if (status === 'idle') return 'rgba(244, 197, 66, 0.14)';
    return 'rgba(34, 255, 136, 0.16)';
  }, [status]);

  /* ===================================================
     LASER ANIMATION
  =================================================== */

  useEffect(() => {
    laserAnimation.setValue(0);
    laserPulse.setValue(0.75);

    const sweep = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnimation, {
          toValue: 1,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnimation, {
          toValue: 0,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(laserPulse, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(laserPulse, {
          toValue: 0.65,
          duration: 750,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );

    laserLoopRef.current = sweep;
    pulseLoopRef.current = pulse;

    sweep.start();
    pulse.start();

    return () => {
      sweep.stop();
      pulse.stop();
      laserLoopRef.current = null;
      pulseLoopRef.current = null;
    };
  }, [laserAnimation, laserPulse]);

  const laserTranslateY = laserAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [12, FACE_FRAME_HEIGHT - 28],
  });

  /* ===================================================
     MOUNT / UNMOUNT
  =================================================== */

  useEffect(() => {
    mountedRef.current = true;
    speechEnabledRef.current = true;

    return () => {
      mountedRef.current = false;
      laserLoopRef.current?.stop();
      pulseLoopRef.current?.stop();
      Speech.stop().catch(() => {});
    };
  }, []);

  /* ===================================================
     CAMERA PERMISSION
  =================================================== */

  const askPermission = async () => {
    try {
      const result = await requestPermission();

      if (!result.granted) {
        showPopup(
          'warning',
          'Autorisation de la caméra',
          'Veuillez autoriser l’accès à la caméra pour utiliser la reconnaissance faciale.',
        );
      }
    } catch (error: any) {
      showPopup(
        'error',
        'Erreur de caméra',
        error?.message ||
          'Impossible de demander l’autorisation de la caméra.',
      );
    }
  };

  /* ===================================================
     CAMERA READY
  =================================================== */

  const handleCameraReady = () => {
    console.log('[FACIAL] FRONT CAMERA READY');

    setCameraReady(true);
    setCameraError(null);
    setStatus('idle');

    setMessage(
      'Caméra frontale prête. Placez votre visage devant la caméra.',
    );
  };

  /* ===================================================
     CAMERA ERROR
  =================================================== */

  const handleCameraError = (event: any) => {
    console.error(
      '[FACIAL CAMERA ERROR]',
      event?.nativeEvent,
    );

    setCameraReady(false);

    setCameraError(
      event?.nativeEvent?.message ||
        'Impossible de démarrer la caméra.',
    );
  };

  /* ===================================================
     CAMERA CAPTURE
     SAME SETTINGS FOR ALL CAPTURES
  =================================================== */

  const captureFrame = useCallback(
    async (): Promise<string> => {
      if (!cameraRef.current || !cameraReady) {
        throw new Error('Caméra indisponible.');
      }

      if (
        processingRef.current === false &&
        !mountedRef.current
      ) {
        throw new Error('Écran indisponible.');
      }

      const picture =
        await cameraRef.current.takePictureAsync({
          quality: CAMERA_CAPTURE_QUALITY,
          skipProcessing: false,
        });

      if (!picture?.uri) {
        throw new Error(
          'Impossible de capturer une image.',
        );
      }

      return picture.uri;
    },
    [cameraReady],
  );

  /* ===================================================
     HARDWARE BACK
  =================================================== */

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (scanning) {
          return true;
        }

        router.back();
        return true;
      },
    );

    return () => subscription.remove();
  }, [scanning, router]);

  /* ===================================================
     FACIAL ATTENDANCE
  =================================================== */

  const handleAttendance = async () => {
    if (processingRef.current) return;

    if (!permission?.granted) {
      await askPermission();
      return;
    }

    if (!cameraReady || !cameraRef.current) {
      showPopup(
        'warning',
        'Caméra indisponible',
        'Veuillez patienter jusqu’à ce que la caméra soit prête.',
      );
      return;
    }

    if (!detector) {
      showPopup(
        'warning',
        'Détecteur facial',
        'Le détecteur ML Kit est encore en cours de chargement. Veuillez patienter.',
      );
      return;
    }

    Speech.stop().catch(() => {});

    speechEnabledRef.current = true;
    lastSpokenMessageRef.current = '';
    lastSpeechTimeRef.current = 0;

    processingRef.current = true;

    setScanning(true);
    setEmployeeName('');
    setEmployeePhotoUri(null);
    setInstruction('');
    setStatus('initializing');

    let attendanceSucceeded = false;

    try {
      setStatus('liveness');
      setMessage('Vérification de présence réelle...');

      speakFrench(
        'Veuillez regarder directement la caméra. Nous allons vérifier votre présence.',
      );

      const liveness = await verifyLiveness({
        detector,
        captureFrame,
        isActive: () => mountedRef.current,
        onInstruction: announceInstruction,
      });

      if (!mountedRef.current) return;

      if (!liveness.success) {
        throw new Error(
          liveness.state.message ||
            'Échec de la vérification faciale.',
        );
      }

      setStatus('detecting');
      setMessage('Replacez votre visage bien en face de la caméra...');
      announceInstruction(
        'Vérification réussie. Regardez bien en face de la caméra.',
      );

      await sleep(700);

      let finalImageUri = '';
      let detection: any = null;
      let frontalFaceFound = false;

      for (let attempt = 0; attempt < 12; attempt++) {
        if (!mountedRef.current) return;

        finalImageUri = await captureFrame();

        detection = await detectFaces(
          detector,
          finalImageUri,
          {
            minFaceSize: 0.10,
            requireSingleFace: true,
          },
        );

        if (
          detection?.success &&
          Array.isArray(detection.faces) &&
          detection.faces.length === 1
        ) {
          const yaw = detection.faces[0].headEulerAngleY ?? 0;

          if (Math.abs(yaw) <= 12) {
            frontalFaceFound = true;
            break;
          }
        }

        await sleep(250);
      }

      if (
        !frontalFaceFound ||
        !detection?.success ||
        !Array.isArray(detection.faces) ||
        detection.faces.length !== 1
      ) {
        throw new Error(
          'Impossible de capturer un visage frontal. Regardez directement la caméra et recommencez.',
        );
      }

      const face = detection.faces[0];
      const finalYaw = face.headEulerAngleY ?? 0;

      if (Math.abs(finalYaw) > 15) {
        throw new Error(
          'Veuillez garder votre visage bien en face de la caméra.',
        );
      }

      if (!mountedRef.current) return;

      setStatus('recognizing');
      setMessage('Génération du modèle facial...');

      const liveEmbedding = await generateFaceEmbedding(
        finalImageUri,
        face,
      );

      if (
        !Array.isArray(liveEmbedding) ||
        liveEmbedding.length !== FACE_EMBEDDING_SIZE ||
        !liveEmbedding.every(
          value => typeof value === 'number' && Number.isFinite(value),
        )
      ) {
        throw new Error('Le modèle facial généré est invalide.');
      }

      if (!mountedRef.current) return;

      setMessage('Identification de l’employé...');

      const employees = await getActiveEmployees();

      let matchedEmployee: any = null;
      let bestSimilarity = -1;
      let matchedSimilarity = -1;
      let employeesWithTemplate = 0;
      let validTemplates = 0;

      for (const employee of employees) {
        if (!employee.facial_template) continue;
        employeesWithTemplate++;

        const savedEmbedding = parseFaceTemplate(employee.facial_template);
        if (!savedEmbedding || savedEmbedding.length !== FACE_EMBEDDING_SIZE) {
          continue;
        }
        validTemplates++;

        try {
          const comparison = compareFaces(
            liveEmbedding,
            savedEmbedding,
            FACE_MATCH_THRESHOLD,
          );
          const similarity = comparison.similarity;

          if (!Number.isFinite(similarity) || similarity < -1 || similarity > 1) {
            continue;
          }

          if (similarity > bestSimilarity) {
            bestSimilarity = similarity;
          }

          if (comparison.matched && similarity > matchedSimilarity) {
            matchedSimilarity = similarity;
            matchedEmployee = employee;
          }
        } catch (error) {
          console.warn('[FACIAL DIAGNOSTIC] COMPARISON ERROR:', employee.id, error);
        }
      }

      if (employees.length === 0) {
        showUnknownEmployeePopup(
          'Aucun employé enregistré',
          'Aucun employé actif n’est disponible dans la base de données. Veuillez contacter votre responsable.',
        );
        return;
      }

      if (employeesWithTemplate === 0) {
        showUnknownEmployeePopup(
          'Visage non enregistré',
          'Aucun employé ne possède encore de modèle facial enregistré. Veuillez contacter votre responsable pour enregistrer votre visage.',
        );
        return;
      }

      if (validTemplates === 0) {
        showUnknownEmployeePopup(
          'Modèle facial indisponible',
          'Les modèles faciaux enregistrés sont invalides ou illisibles. Veuillez contacter votre responsable.',
        );
        return;
      }

      if (!matchedEmployee) {
        const bestPct =
          bestSimilarity >= 0
            ? (bestSimilarity * 100).toFixed(2) + '%'
            : 'indisponible';
        const thresholdPct =
          (FACE_MATCH_THRESHOLD * 100).toFixed(0) + '%';

        showUnknownEmployeePopup(
          'Visage non reconnu',
          'Votre visage ne correspond à aucun employé enregistré dans Life’s Art Staff.\n\n' +
            'Similarité maximale : ' +
            bestPct +
            '\n' +
            'Seuil requis : ' +
            thresholdPct +
            '\n\n' +
            'Si vous êtes un employé, veuillez contacter votre responsable pour vérifier votre enregistrement facial.',
        );
        return;
      }

      if (!mountedRef.current) return;

      setStatus('saving');
      setMessage('Enregistrement de la présence...');

      const result: any = await registerAttendance(
        matchedEmployee.id,
        'facial',
        undefined,
        {
          cooldownMinutes: ATTENDANCE_COOLDOWN_MINUTES,
          allowMixedMethods: ALLOW_MIXED_METHODS,
        },
      );

      if (!mountedRef.current) return;

      const attendanceRecord = result?.attendance ?? result ?? {};
      const resolvedAction: 'check_in' | 'check_out' =
        result?.action === 'check_out'
          ? 'check_out'
          : result?.action === 'check_in'
            ? 'check_in'
            : attendanceRecord?.check_out
              ? 'check_out'
              : 'check_in';

      const name = [matchedEmployee.first_name, matchedEmployee.last_name]
        .filter(Boolean)
        .join(' ');

      setEmployeeName(name);
      setEmployeePhotoUri(matchedEmployee.photo_uri || null);
      setStatus('success');

      attendanceSucceeded = true;

      const isCheckIn = resolvedAction === 'check_in';
      const successMessage = isCheckIn
        ? 'Votre pointage d’entrée a été enregistré avec succès.'
        : 'Votre pointage de sortie a été enregistré avec succès.';

      const attendanceTime = isCheckIn
        ? attendanceRecord.check_in ?? '--:--'
        : attendanceRecord.check_out ?? '--:--';

      const confidencePct =
        matchedSimilarity >= 0
          ? `${Math.round(matchedSimilarity * 100)}%`
          : undefined;

      setMessage(successMessage);
      announceInstruction(successMessage);

      speechEnabledRef.current = false;
      Speech.stop().catch(() => {});

      router.replace({
        pathname: '/(tabs)/history',
        params: {
          faceSuccess: '1',
          action: resolvedAction,
          employeeName: name,
          employeeCode: matchedEmployee.employee_code ?? '',
          photoUri: matchedEmployee.photo_uri ?? '',
          time: attendanceTime,
          confidence: confidencePct,
          message: successMessage,
        },
      });
    } catch (error: any) {
      const errorMessage =
        error?.message || 'Une erreur est survenue. Veuillez réessayer.';

      if (mountedRef.current) {
        setStatus('error');
        setMessage(errorMessage);
        setInstruction('');

        Speech.stop().catch(() => {});

        showPopup(
          'error',
          'Reconnaissance faciale',
          errorMessage,
          'Réessayer',
        );
      }
    } finally {
      processingRef.current = false;

      if (mountedRef.current) {
        setScanning(false);

        if (!attendanceSucceeded) {
          setInstruction('');
          Speech.stop().catch(() => {});
          speechEnabledRef.current = true;
          lastSpokenMessageRef.current = '';
        }
      }
    }
  };

  /* ===================================================
     PERMISSION LOADING / DENIED
  =================================================== */

  if (!permission) {
    return (
      <View style={styles.permissionScreen}>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.permissionText}>
          Vérification de l’autorisation caméra...
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar barStyle="light-content" />
        <SafeAreaView style={styles.permissionScreen} edges={['top', 'bottom']}>
          <Ionicons name="camera-outline" size={58} color={COLORS.primary} />
          <Text style={styles.permissionTitle}>Autorisation de la caméra</Text>
          <Text style={styles.permissionDescription}>
            Autorisez l’accès à la caméra pour utiliser la reconnaissance faciale et enregistrer votre présence.
          </Text>
          <Pressable style={styles.mainButton} onPress={askPermission}>
            <View style={styles.buttonContent}>
              <Ionicons name="camera" size={20} color={COLORS.dark} />
              <Text style={styles.mainButtonText}>Autoriser la caméra</Text>
            </View>
          </Pressable>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Retour</Text>
          </Pressable>
        </SafeAreaView>
      </>
    );
  }

  /* =====================================================
     MAIN UI
  ===================================================== */

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      {!cameraError ? (
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="front"
          onCameraReady={handleCameraReady}
          onMountError={handleCameraError}
        />
      ) : (
        <View style={styles.cameraError}>
          <Ionicons name="camera-off-outline" size={54} color={COLORS.danger} />
          <Text style={styles.permissionTitle}>Erreur de caméra</Text>
          <Text style={styles.permissionDescription}>{cameraError}</Text>
          <Pressable
            style={styles.mainButton}
            onPress={() => {
              setCameraReady(false);
              setCameraError(null);
            }}
          >
            <View style={styles.buttonContent}>
              <Ionicons name="refresh" size={20} color={COLORS.dark} />
              <Text style={styles.mainButtonText}>Réessayer</Text>
            </View>
          </Pressable>
        </View>
      )}

      {!cameraError && (
        <>
          {/* FACE FRAME — PRO CORNERS & LASER */}
          <View pointerEvents="none" style={styles.faceFrame}>
            <View
              style={[
                styles.frameGuideBorder,
                { borderColor: frameSubtleBorder },
              ]}
            />

            <View
              style={[
                styles.corner,
                styles.topLeft,
                { borderColor: frameAccentColor },
              ]}
            />
            <View
              style={[
                styles.cornerTickH,
                { top: 0, left: CORNER_SIZE - 2, backgroundColor: frameAccentColor },
              ]}
            />

            <View
              style={[
                styles.corner,
                styles.topRight,
                { borderColor: frameAccentColor },
              ]}
            />

            <View
              style={[
                styles.corner,
                styles.bottomLeft,
                { borderColor: frameAccentColor },
              ]}
            />

            <View
              style={[
                styles.corner,
                styles.bottomRight,
                { borderColor: frameAccentColor },
              ]}
            />

            <Animated.View
              style={[
                styles.laserContainer,
                {
                  opacity: scanning || status === 'idle' ? laserPulse : 0.45,
                  transform: [{ translateY: laserTranslateY }],
                },
              ]}
            >
              <View style={styles.laserGlow} />
              <View style={styles.laserLine} />
            </Animated.View>
          </View>

          {/* HEADER */}
          <SafeAreaView style={styles.header} edges={['top']}>
            <View style={styles.headerRow}>
              <Pressable
                style={styles.iconButton}
                onPress={() => {
                  if (!scanning) router.back();
                }}
                disabled={scanning}
              >
                <Ionicons name="arrow-back" size={22} color={COLORS.white} />
              </Pressable>

              <View style={styles.headerText}>
                <Text style={styles.headerTitle}>RECONNAISSANCE FACIALE</Text>
                <Text style={styles.headerSubtitle}>Caméra frontale · Biometrie</Text>
              </View>

              <View style={styles.iconButton}>
                <Ionicons name="scan" size={22} color={frameAccentColor} />
              </View>
            </View>
          </SafeAreaView>

          {/* BOTTOM STATUS */}
          <SafeAreaView style={styles.bottom} edges={['bottom']}>
            <View style={styles.statusCard}>
              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: frameAccentColor },
                  ]}
                />
                <Text style={styles.statusTitle}>
                  {status === 'idle' && 'Prêt'}
                  {status === 'initializing' && 'Initialisation'}
                  {status === 'liveness' && 'Vérification de présence'}
                  {status === 'detecting' && 'Détection du visage'}
                  {status === 'recognizing' && 'Identification'}
                  {status === 'saving' && 'Enregistrement'}
                  {status === 'success' && 'Présence enregistrée'}
                  {status === 'error' && 'Erreur'}
                </Text>
              </View>

              <Text style={styles.message}>{message}</Text>
              {!!instruction && <Text style={styles.instruction}>{instruction}</Text>}
              {!!employeeName && <Text style={styles.employeeName}>{employeeName}</Text>}

              {!cameraReady && (
                <Text style={styles.cameraHint}>Initialisation de la caméra...</Text>
              )}
              {cameraReady && !detector && (
                <Text style={styles.cameraHint}>
                  Chargement du détecteur facial ML Kit...
                </Text>
              )}
            </View>

            <Pressable
              style={[
                styles.mainButton,
                (!cameraReady || !detector || scanning) && styles.disabledButton,
              ]}
              onPress={handleAttendance}
              disabled={!cameraReady || !detector || scanning}
            >
              {scanning ? (
                <View style={styles.buttonContent}>
                  <ActivityIndicator size="small" color={COLORS.dark} />
                  <Text style={styles.mainButtonText}>Vérification en cours...</Text>
                </View>
              ) : (
                <View style={styles.buttonContent}>
                  <Ionicons name="scan" size={21} color={COLORS.dark} />
                  <Text style={styles.mainButtonText}>Vérifier ma présence</Text>
                </View>
              )}
            </Pressable>
          </SafeAreaView>
        </>
      )}

      {/* CUSTOM MODAL POPUP */}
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
                popup.type === 'success' && styles.popupIconSuccess,
                popup.type === 'error' && styles.popupIconError,
              ]}
            >
              <Ionicons
                name={
                  popup.type === 'success'
                    ? 'checkmark-circle'
                    : popup.type === 'error'
                      ? 'close-circle'
                      : 'alert-circle'
                }
                size={34}
                color={
                  popup.type === 'success'
                    ? COLORS.success
                    : popup.type === 'error'
                      ? COLORS.danger
                      : '#D9A900'
                }
              />
            </View>

            {popup.type === 'success' && (
              <View style={styles.successEmployeeSection}>
                <View style={styles.successPhotoFrame}>
                  {employeePhotoUri ? (
                    <Image
                      source={{ uri: employeePhotoUri }}
                      style={styles.successEmployeePhoto}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.successPhotoFallback}>
                      <Text style={styles.successPhotoInitials}>
                        {employeeName
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map(part => part.charAt(0))
                          .join('')
                          .toUpperCase() || 'EM'}
                      </Text>
                    </View>
                  )}
                  <View style={styles.successPhotoCheck}>
                    <Ionicons name="checkmark" size={15} color={COLORS.white} />
                  </View>
                </View>

                <Text style={styles.successEmployeeName}>{employeeName}</Text>

                <View style={styles.successAttendanceBadge}>
                  <Ionicons
                    name={
                      popup.title === 'Arrivée enregistrée'
                        ? 'log-in-outline'
                        : 'log-out-outline'
                    }
                    size={14}
                    color={COLORS.success}
                  />
                  <Text style={styles.successAttendanceBadgeText}>
                    {popup.title === 'Arrivée enregistrée'
                      ? 'ENTRÉE CONFIRMÉE'
                      : 'SORTIE CONFIRMÉE'}
                  </Text>
                </View>
              </View>
            )}

            <Text style={styles.popupTitle}>{popup.title}</Text>
            <Text style={styles.popupMessage}>{popup.message}</Text>

            <Pressable
              style={[
                styles.popupButton,
                popup.type === 'success' && styles.popupButtonSuccess,
              ]}
              onPress={closePopup}
            >
              <Ionicons
                name={popup.type === 'success' ? 'time-outline' : 'refresh'}
                size={19}
                color={COLORS.dark}
              />
              <Text style={styles.popupButtonText}>{popup.buttonText}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* =====================================================
   STYLES
===================================================== */

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },

  camera: {
    flex: 1,
    width: '100%',
    backgroundColor: '#000000',
  },

  faceFrame: {
    position: 'absolute',
    width: FACE_FRAME_WIDTH,
    height: FACE_FRAME_HEIGHT,
    top: '50%',
    left: '50%',
    marginTop: -FACE_FRAME_HEIGHT / 2,
    marginLeft: -FACE_FRAME_WIDTH / 2,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    zIndex: 5,
    elevation: 5,
  },

  frameGuideBorder: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
    borderRadius: CORNER_RADIUS,
  },

  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    zIndex: 3,
  },

  cornerTickH: {
    position: 'absolute',
    width: 10,
    height: 2,
    borderRadius: 1,
    opacity: 0.7,
    zIndex: 3,
  },

  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: CORNER_RADIUS,
  },

  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: CORNER_RADIUS,
  },

  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: CORNER_RADIUS,
  },

  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: CORNER_RADIUS,
  },

  laserContainer: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 28,
    justifyContent: 'center',
    zIndex: 4,
  },

  laserGlow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.laserSoft,
  },

  laserLine: {
    height: 2.5,
    borderRadius: 2,
    backgroundColor: COLORS.laser,
    shadowColor: COLORS.laser,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 14,
    elevation: 8,
  },

  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 6,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },

  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(17, 24, 39, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerText: {
    flex: 1,
    alignItems: 'center',
  },

  headerTitle: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },

  headerSubtitle: {
    color: COLORS.white,
    opacity: 0.78,
    fontSize: 11,
    marginTop: 2,
  },

  bottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 6,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },

  statusCard: {
    backgroundColor: 'rgba(17, 24, 39, 0.76)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 14,
    marginBottom: 12,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },

  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 9,
  },

  statusTitle: {
    color: COLORS.white,
    fontWeight: '900',
    fontSize: 13,
  },

  message: {
    color: COLORS.white,
    fontSize: 12,
    lineHeight: 19,
  },

  instruction: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 8,
  },

  employeeName: {
    color: '#4ADE80',
    fontWeight: '900',
    fontSize: 15,
    marginTop: 8,
  },

  cameraHint: {
    color: COLORS.primary,
    fontSize: 11,
    marginTop: 7,
    lineHeight: 17,
  },

  mainButton: {
    minHeight: 55,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    elevation: 4,
  },

  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  mainButtonText: {
    color: COLORS.dark,
    fontSize: 14,
    fontWeight: '900',
  },

  disabledButton: {
    opacity: 0.45,
  },

  permissionScreen: {
    flex: 1,
    backgroundColor: COLORS.dark,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },

  permissionText: {
    color: COLORS.white,
    marginTop: 12,
  },

  permissionTitle: {
    color: COLORS.white,
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 18,
  },

  permissionDescription: {
    color: '#D1D5DB',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 20,
  },

  backButton: {
    padding: 14,
    marginTop: 12,
  },

  backButtonText: {
    color: COLORS.white,
    fontWeight: '800',
  },

  cameraError: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },

  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },

  popupCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 23,
    paddingHorizontal: 23,
    paddingTop: 25,
    paddingBottom: 22,
    alignItems: 'center',
    elevation: 15,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
  },

  popupIcon: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#FFF5D6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  popupIconSuccess: {
    backgroundColor: '#E7F8EF',
  },

  popupIconError: {
    backgroundColor: '#FDECEC',
  },

  successEmployeeSection: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 17,
    paddingVertical: 5,
  },

  successPhotoFrame: {
    width: 112,
    height: 112,
    borderRadius: 56,
    padding: 4,
    backgroundColor: '#E7F8EF',
    borderWidth: 2,
    borderColor: '#B8E8CD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    position: 'relative',
  },

  successEmployeePhoto: {
    width: '100%',
    height: '100%',
    borderRadius: 52,
    backgroundColor: '#F3F4F6',
  },

  successPhotoFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 52,
    backgroundColor: '#FFF3C4',
    alignItems: 'center',
    justifyContent: 'center',
  },

  successPhotoInitials: {
    color: '#8A6500',
    fontSize: 30,
    fontWeight: '900',
  },

  successPhotoCheck: {
    position: 'absolute',
    right: -1,
    bottom: 1,
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: COLORS.success,
    borderWidth: 3,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },

  successEmployeeName: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 9,
  },

  successAttendanceBadge: {
    minHeight: 30,
    borderRadius: 16,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E7F8EF',
  },

  successAttendanceBadgeText: {
    color: COLORS.success,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  popupTitle: {
    color: '#111827',
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 10,
  },

  popupMessage: {
    color: '#4B5563',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 22,
  },

  popupButton: {
    width: '100%',
    minHeight: 49,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },

  popupButtonSuccess: {
    backgroundColor: '#F4C542',
  },

  popupButtonText: {
    color: COLORS.dark,
    fontSize: 14,
    fontWeight: '900',
  },
});