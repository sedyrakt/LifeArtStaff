/**
 * LIFE'S ART STAFF
 * QR CODE ATTENDANCE SCREEN
 *
 * FEATURES:
 * - Front / Back camera switching
 * - Back camera by default
 * - Fast camera switching without remount
 * - Full screen camera preview
 * - Transparent green QR corners
 * - Animated green scanning laser (up / down)
 * - French voice instructions (TTS)
 * - Speech anti-repeat protection
 * - Offline QR recognition
 * - SQLite attendance
 * - Check-in / Check-out
 * - Torch support
 * - Camera permission and retry
 * - Safe focus / unmount cleanup
 * - Redirect to history.tsx with success modal params
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Easing,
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

import {
  Stack,
  useFocusEffect,
  useRouter,
} from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getEmployeeByQR,
  getEmployeeByCode,
  Employee,
} from '../../database/employees';

import {
  registerAttendance,
} from '../../database/attendance';

/* =====================================================
   CONFIGURATION
===================================================== */

const COLORS = {
  primary: '#F4C542',
  dark: '#111827',
  white: '#FFFFFF',
  success: '#16A36A',
  danger: '#DC4545',
  muted: '#9CA3AF',
  laser: '#22FF88',
};

const QR_PREFIX = 'LIFESART-STAFF:';

const FRAME_SIZE = 260;
const CORNER_SIZE = 44;
const CORNER_THICKNESS = 4;

const CAMERA_START_TIMEOUT_MS = 10000;
const CAMERA_SWITCH_FALLBACK_MS = 1500;

const LASER_DURATION_MS = 1600;

const SPEECH_LANGUAGE = 'fr-FR';
const SPEECH_RATE = 0.92;
const SPEECH_PITCH = 1.0;
const SPEECH_COOLDOWN_MS = 700;

/* =====================================================
   TYPES
===================================================== */

type ScanStatus =
  | 'idle'
  | 'initializing'
  | 'scanning'
  | 'saving'
  | 'success'
  | 'error';

type AttendanceAction = 'check_in' | 'check_out';

type CameraFacing = 'front' | 'back';

type BarcodeEvent = {
  data: string;
};

/* =====================================================
   SCREEN
===================================================== */

export default function QRCodeAttendanceScreen() {
  const router = useRouter();

  const cameraRef = useRef<CameraView>(null);

  const mountedRef = useRef(true);

  const scanLock = useRef(false);

  const processingRef = useRef(false);

  const cameraReadyRef = useRef(false);

  const permissionAsked = useRef(false);

  const switchingRef = useRef(false);

  const switchTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ===================================================
     SPEECH REFERENCES
  =================================================== */

  const lastSpokenMessageRef = useRef('');

  const lastSpeechTimeRef = useRef(0);

  const speechEnabledRef = useRef(true);

  /* ===================================================
     LASER ANIMATION REFERENCES
  =================================================== */

  const laserAnimation = useRef(
    new Animated.Value(0),
  ).current;

  const laserLoopRef =
    useRef<Animated.CompositeAnimation | null>(null);

  /* ===================================================
     CAMERA STATES
  =================================================== */

  const [permission, requestPermission] =
    useCameraPermissions();

  const [cameraReady, setCameraReady] = useState(false);

  const [cameraError, setCameraError] =
    useState<string | null>(null);

  const [cameraStuck, setCameraStuck] = useState(false);

  const [cameraKey, setCameraKey] = useState(0);

  const [screenFocused, setScreenFocused] = useState(true);

  const [torchEnabled, setTorchEnabled] = useState(false);

  const [processing, setProcessing] = useState(false);

  const [status, setStatus] = useState<ScanStatus>('idle');

  const [message, setMessage] = useState(
    'Placez le QR Code dans le cadre.',
  );

  const [employeeName, setEmployeeName] = useState('');

  const [employeeCode, setEmployeeCode] = useState('');

  const [lastAction, setLastAction] =
    useState<AttendanceAction | null>(null);

  // Back camera is the default camera.
  const [cameraFacing, setCameraFacing] =
    useState<CameraFacing>('back');

  const [switchingCamera, setSwitchingCamera] =
    useState(false);

  /* ===================================================
     FRENCH TEXT TO SPEECH
  =================================================== */

  const speakFrench = useCallback((
    text: string,
    force = false,
  ) => {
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

    // Avoid repeating the same sentence.
    if (
      lastSpokenMessageRef.current === cleanText &&
      !force
    ) {
      return;
    }

    const now = Date.now();

    // Prevent instructions from being announced too frequently.
    if (
      !force &&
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
          volume: 1.0,
          onStart: () => {
            console.log('[QR SPEECH] Started:', cleanText);
          },
          onDone: () => {
            console.log('[QR SPEECH] Completed:', cleanText);
          },
          onStopped: () => {
            console.log('[QR SPEECH] Stopped');
          },
          onError: error => {
            console.warn('[QR SPEECH] Error:', error);
          },
        });
      })
      .catch(error => {
        console.warn('[QR SPEECH] Playback error:', error);
      });
  }, []);

  /* ===================================================
     SPEECH INSTRUCTION
  =================================================== */

  const announceInstruction = useCallback((
    text: string,
    force = false,
  ) => {
    if (!mountedRef.current) return;

    setMessage(text);

    speakFrench(text, force);
  }, [speakFrench]);

  /* ===================================================
     LASER ANIMATION
     CONTINUOUS UP / DOWN MOVEMENT
  =================================================== */

  useEffect(() => {
    if (!screenFocused) {
      laserLoopRef.current?.stop();
      laserLoopRef.current = null;
      laserAnimation.setValue(0);
      return;
    }

    laserAnimation.setValue(0);

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnimation, {
          toValue: 1,
          duration: LASER_DURATION_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnimation, {
          toValue: 0,
          duration: LASER_DURATION_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    laserLoopRef.current = animation;
    animation.start();

    return () => {
      animation.stop();
      laserLoopRef.current = null;
    };
  }, [screenFocused, laserAnimation]);

  const laserTranslateY = laserAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, FRAME_SIZE - 2],
  });

  /* ===================================================
     CAMERA SWITCH TIMER CLEANUP
  =================================================== */

  const clearSwitchTimer = useCallback(() => {
    if (switchTimerRef.current !== null) {
      clearTimeout(switchTimerRef.current);
      switchTimerRef.current = null;
    }
  }, []);

  /* ===================================================
     MOUNT / UNMOUNT
  =================================================== */

  useEffect(() => {
    mountedRef.current = true;
    speechEnabledRef.current = true;

    return () => {
      mountedRef.current = false;
      speechEnabledRef.current = false;
      laserLoopRef.current?.stop();
      clearSwitchTimer();
      Speech.stop().catch(() => {});
    };
  }, [clearSwitchTimer]);

  /* ===================================================
     SCREEN FOCUS
  =================================================== */

  useFocusEffect(
    useCallback(() => {
      mountedRef.current = true;
      speechEnabledRef.current = true;
      scanLock.current = false;
      processingRef.current = false;
      setProcessing(false);
      setScreenFocused(true);

      return () => {
        setScreenFocused(false);
        cameraReadyRef.current = false;
        setCameraReady(false);
        scanLock.current = false;
        processingRef.current = false;
        switchingRef.current = false;
        clearSwitchTimer();
        setSwitchingCamera(false);
        setProcessing(false);
        speechEnabledRef.current = false;
        lastSpokenMessageRef.current = '';
        Speech.stop().catch(() => {});
      };
    }, [clearSwitchTimer]),
  );

  /* ===================================================
     CAMERA PERMISSION
  =================================================== */

  const askPermission = useCallback(async () => {
    try {
      const result = await requestPermission();

      if (!result.granted) {
        Alert.alert(
          'Permission caméra',
          'Autorisez la caméra pour scanner les QR Codes.',
        );
      }
    } catch (error: any) {
      Alert.alert(
        'Erreur caméra',
        error?.message ||
          'Impossible de demander la permission.',
      );
    }
  }, [requestPermission]);

  useEffect(() => {
    if (
      permission &&
      !permission.granted &&
      permission.canAskAgain &&
      !permissionAsked.current
    ) {
      permissionAsked.current = true;
      askPermission();
    }
  }, [permission, askPermission]);

  /* ===================================================
     CAMERA SWITCH COMPLETED
  =================================================== */

  const finishCameraSwitch = useCallback(() => {
    if (!mountedRef.current) return;

    clearSwitchTimer();
    switchingRef.current = false;
    setSwitchingCamera(false);
    setStatus('idle');
    setMessage('Caméra prête. Placez le QR Code dans le cadre.');

    console.log('[QR] CAMERA SWITCH COMPLETED:', cameraFacing);
  }, [cameraFacing, clearSwitchTimer]);

  /* ===================================================
     CAMERA READY
  =================================================== */

  const handleCameraReady = useCallback(() => {
    console.log('[QR] CAMERA READY:', cameraFacing);

    cameraReadyRef.current = true;
    setCameraReady(true);
    setCameraStuck(false);
    setCameraError(null);

    if (switchingRef.current) {
      finishCameraSwitch();
      return;
    }

    setStatus('idle');
    setMessage('Caméra prête. Placez le QR Code dans le cadre.');

    speakFrench(
      cameraFacing === 'back'
        ? 'Caméra arrière prête. Présentez votre QR Code devant la caméra.'
        : 'Caméra frontale prête. Présentez votre QR Code devant la caméra.',
      true,
    );
  }, [cameraFacing, finishCameraSwitch, speakFrench]);

  /* ===================================================
     CAMERA ERROR
  =================================================== */

  const handleCameraError = useCallback((event: any) => {
    console.error('[QR CAMERA ERROR]', event?.nativeEvent);

    cameraReadyRef.current = false;
    setCameraReady(false);
    clearSwitchTimer();
    switchingRef.current = false;
    setSwitchingCamera(false);

    const errorMessage =
      event?.nativeEvent?.message ||
      event?.message ||
      'Impossible de démarrer la caméra.';

    setCameraError(errorMessage);

    announceInstruction(
      'Impossible de démarrer la caméra. Veuillez réessayer.',
      true,
    );
  }, [clearSwitchTimer, announceInstruction]);

  /* ===================================================
     CAMERA TIMEOUT
  =================================================== */

  useEffect(() => {
    if (
      !permission?.granted ||
      !screenFocused ||
      cameraReady ||
      cameraError
    ) {
      setCameraStuck(false);
      return;
    }

    const timeout = setTimeout(() => {
      if (!cameraReadyRef.current && mountedRef.current) {
        setCameraStuck(true);
        announceInstruction(
          'La caméra ne démarre pas. Vérifiez les autorisations.',
          true,
        );
      }
    }, CAMERA_START_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [
    permission?.granted,
    screenFocused,
    cameraReady,
    cameraError,
    cameraKey,
    announceInstruction,
  ]);

  /* ===================================================
     CAMERA RETRY
  =================================================== */

  const retryCamera = useCallback(() => {
    clearSwitchTimer();
    cameraReadyRef.current = false;
    switchingRef.current = false;
    setSwitchingCamera(false);
    setCameraReady(false);
    setCameraError(null);
    setCameraStuck(false);
    setTorchEnabled(false);
    scanLock.current = false;
    processingRef.current = false;
    setProcessing(false);
    setStatus('initializing');
    setCameraKey(previous => previous + 1);
  }, [clearSwitchTimer]);

  /* ===================================================
     FRONT / BACK CAMERA SWITCH
  =================================================== */

  const toggleCamera = useCallback(() => {
    if (
      !mountedRef.current ||
      !screenFocused ||
      !cameraReadyRef.current ||
      processingRef.current ||
      scanLock.current ||
      switchingRef.current
    ) {
      return;
    }

    switchingRef.current = true;
    setSwitchingCamera(true);
    clearSwitchTimer();

    const nextCamera: CameraFacing =
      cameraFacing === 'back' ? 'front' : 'back';

    console.log('[QR] FAST CAMERA SWITCH:', {
      from: cameraFacing,
      to: nextCamera,
    });

    setCameraFacing(nextCamera);
    setStatus('initializing');
    setMessage(
      nextCamera === 'back'
        ? 'Passage vers la caméra dorsale...'
        : 'Passage vers la caméra frontale...',
    );

    switchTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;

      console.log('[QR] CAMERA SWITCH FALLBACK');
      switchingRef.current = false;
      setSwitchingCamera(false);
      setStatus('idle');
      setMessage('Caméra prête. Placez le QR Code dans le cadre.');
      switchTimerRef.current = null;
    }, CAMERA_SWITCH_FALLBACK_MS);
  }, [cameraFacing, screenFocused, clearSwitchTimer]);

  /* ===================================================
     FIND EMPLOYEE FROM QR
  =================================================== */

  const findEmployeeFromQR = useCallback(
    async (rawValue: string): Promise<Employee | null> => {
      const value = rawValue.trim();

      if (!value) return null;

      let employee = await getEmployeeByQR(value);

      if (employee) return employee;

      if (value.startsWith(QR_PREFIX)) {
        const employeeCodeValue = value
          .slice(QR_PREFIX.length)
          .trim();

        if (!employeeCodeValue) return null;

        employee = await getEmployeeByCode(employeeCodeValue);

        if (employee) return employee;
      }

      return null;
    },
    [],
  );

  /* ===================================================
     RELEASE SCAN LOCK
  =================================================== */

  const releaseScanLock = useCallback(() => {
    scanLock.current = false;
    processingRef.current = false;

    if (mountedRef.current) {
      setProcessing(false);
      setStatus('idle');
      setEmployeeName('');
      setEmployeeCode('');
      setLastAction(null);
      setMessage('Caméra prête. Placez le QR Code dans le cadre.');

      speakFrench(
        'Vous pouvez scanner le QR Code suivant.',
        true,
      );
    }
  }, [speakFrench]);

  /* ===================================================
     QR CODE SCANNING
  =================================================== */

  const handleBarcodeScanned = useCallback(
    async ({ data }: BarcodeEvent) => {
      if (!mountedRef.current) return;
      if (!screenFocused) return;
      if (!cameraReadyRef.current) return;
      if (switchingRef.current) return;
      if (scanLock.current || processingRef.current) {
        return;
      }

      scanLock.current = true;
      processingRef.current = true;
      setProcessing(true);
      setStatus('scanning');

      announceInstruction(
        'Code QR détecté. Vérification des informations.',
        true,
      );

      try {
        /* ===========================================
           1. EMPLOYEE LOOKUP
        =========================================== */

        const employee = await findEmployeeFromQR(data);

        if (!employee) {
          throw new Error(
            'Aucun employé ne correspond à ce QR Code.',
          );
        }

        /* ===========================================
           2. EMPLOYEE STATUS
        =========================================== */

        if (employee.status !== 'active') {
          throw new Error(
            'Cet employé est inactif et ne peut pas effectuer de pointage.',
          );
        }

        const fullName = [
          employee.first_name,
          employee.last_name,
        ]
          .filter(Boolean)
          .join(' ');

        announceInstruction(
          `Employé identifié. ${fullName}. Enregistrement du pointage.`,
          true,
        );

        /* ===========================================
           3. REGISTER ATTENDANCE
        =========================================== */

        setStatus('saving');
        setMessage('Enregistrement de la présence...');

        const result = await registerAttendance(
          employee.id,
          'qrcode',
        );

        /* ===========================================
           4. EMPLOYEE INFORMATION
        =========================================== */

        const attendanceTime =
          result.action === 'check_in'
            ? result.attendance.check_in ?? '--:--'
            : result.attendance.check_out ?? '--:--';

        if (!mountedRef.current) return;

        setEmployeeName(fullName);
        setEmployeeCode(employee.employee_code);
        setLastAction(result.action);
        setStatus('success');

        const successMessage =
          result.action === 'check_in'
            ? 'Votre arrivée a été enregistrée avec succès.'
            : 'Votre départ a été enregistré avec succès.';

        setMessage(successMessage);

        /* ===========================================
           5. SUCCESS SPEECH
        =========================================== */

        announceInstruction(
          result.action === 'check_in'
            ? `Pointage réussi. ${fullName}. Votre arrivée a été enregistrée avec succès. Merci.`
            : `Pointage réussi. ${fullName}. Votre départ a été enregistré avec succès. Merci.`,
          true,
        );

        console.log('[QR] ATTENDANCE SUCCESS:', {
          employeeId: employee.id,
          employeeCode: employee.employee_code,
          action: result.action,
          time: attendanceTime,
        });

        /* ===========================================
           6. REDIRECT TO HISTORY WITH SUCCESS MODAL
        =========================================== */

        speechEnabledRef.current = false;
        Speech.stop().catch(() => {});

        router.replace({
          pathname: '/(tabs)/history',
          params: {
            qrSuccess: '1',
            action: result.action,
            employeeName: fullName,
            employeeCode: employee.employee_code,
            photoUri: employee.photo_uri ?? '',
            time: attendanceTime,
            message: successMessage,
          },
        });
      } catch (error: any) {
        console.error('[QR ATTENDANCE]', error);

        const errorMessage =
          error?.message ||
          'Une erreur est survenue pendant le pointage.';

        if (!mountedRef.current) return;

        setStatus('error');
        setMessage(errorMessage);

        announceInstruction(errorMessage, true);

        Alert.alert(
          'Pointage impossible',
          errorMessage,
          [
            {
              text: 'Réessayer',
              onPress: releaseScanLock,
            },
          ],
          {
            cancelable: false,
          },
        );
      } finally {
        if (mountedRef.current) {
          processingRef.current = false;
          setProcessing(false);
        }
      }
    },
    [
      screenFocused,
      findEmployeeFromQR,
      releaseScanLock,
      announceInstruction,
      router,
    ],
  );

  /* ===================================================
     FLASH
  =================================================== */

  const toggleTorch = useCallback(() => {
    if (
      !cameraReadyRef.current ||
      processingRef.current ||
      switchingRef.current
    ) {
      return;
    }

    setTorchEnabled(previous => !previous);
  }, []);

  /* ===================================================
     BACK
  =================================================== */

  const goBack = useCallback(() => {
    if (processingRef.current || switchingRef.current) {
      return;
    }

    router.back();
  }, [router]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (processingRef.current || switchingRef.current) {
          return true;
        }

        router.back();
        return true;
      },
    );

    return () => subscription.remove();
  }, [router]);

  /* ===================================================
     PERMISSION LOADING
  =================================================== */

  if (!permission) {
    return (
      <View style={styles.permissionScreen}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.permissionText}>
          Initialisation de la caméra...
        </Text>
      </View>
    );
  }

  /* ===================================================
     PERMISSION DENIED
  =================================================== */

  if (!permission.granted) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView
          style={styles.permissionScreen}
          edges={['top', 'bottom']}
        >
          <StatusBar barStyle="light-content" />
          <Ionicons
            name="camera-outline"
            size={58}
            color={COLORS.primary}
          />
          <Text style={styles.permissionTitle}>
            Autorisation caméra nécessaire
          </Text>
          <Text style={styles.permissionDescription}>
            Autorisez l&apos;accès à la caméra pour scanner les QR Codes des employés.
          </Text>
          <Pressable style={styles.mainButton} onPress={askPermission}>
            <Text style={styles.mainButtonText}>
              Autoriser la caméra
            </Text>
          </Pressable>
          <Pressable style={styles.backButton} onPress={goBack}>
            <Text style={styles.backButtonText}>Retour</Text>
          </Pressable>
        </SafeAreaView>
      </>
    );
  }

  /* ===================================================
     MAIN CAMERA SCREEN
  =================================================== */

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          headerShown: false,
          animation: 'none',
          gestureEnabled: false,
        }}
      />

      <StatusBar hidden />

      {/* ===============================================
          CAMERA PREVIEW
      =============================================== */}

      {screenFocused && !cameraError && (
        <CameraView
          key={cameraKey}
          ref={cameraRef}
          style={styles.camera}
          facing={cameraFacing}
          mode="picture"
          enableTorch={torchEnabled}
          barcodeScannerSettings={{
            barcodeTypes: ['qr'],
          }}
          onCameraReady={handleCameraReady}
          onMountError={handleCameraError}
          onBarcodeScanned={
            cameraReady && !processing && !switchingCamera
              ? handleBarcodeScanned
              : undefined
          }
        />
      )}

      {/* ===============================================
          CAMERA LOADING
      =============================================== */}

      {!cameraReady && !cameraError && !cameraStuck && (
        <View pointerEvents="none" style={styles.cameraLoading}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.cameraLoadingText}>
            Démarrage de la caméra...
          </Text>
        </View>
      )}

      {/* ===============================================
          CAMERA ERROR
      =============================================== */}

      {(cameraError || cameraStuck) && (
        <View style={styles.cameraError}>
          <Ionicons
            name="warning-outline"
            size={52}
            color={COLORS.primary}
          />
          <Text style={styles.permissionTitle}>
            {cameraError
              ? 'Caméra indisponible'
              : 'La caméra ne démarre pas'}
          </Text>
          <Text style={styles.permissionDescription}>
            {cameraError ||
              "Vérifiez l'autorisation caméra et votre installation expo-camera."}
          </Text>
          <Pressable style={styles.mainButton} onPress={retryCamera}>
            <Text style={styles.mainButtonText}>Réessayer</Text>
          </Pressable>
          <Pressable style={styles.backButton} onPress={goBack}>
            <Text style={styles.backButtonText}>Retour</Text>
          </Pressable>
        </View>
      )}

      {/* ===============================================
          TRANSPARENT GREEN QR FRAME + LASER
      =============================================== */}

      {!cameraError && !cameraStuck && screenFocused && (
        <View pointerEvents="none" style={styles.centerOverlay}>
          <View style={styles.frame}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />

            <Animated.View
              style={[
                styles.laserLine,
                {
                  transform: [
                    {
                      translateY: laserTranslateY,
                    },
                  ],
                },
              ]}
            />
          </View>
        </View>
      )}

      {/* ===============================================
          HEADER
      =============================================== */}

      {!cameraError && !cameraStuck && (
        <SafeAreaView style={styles.header} edges={['top']}>
          <View style={styles.headerRow}>
            <Pressable
              style={styles.iconButton}
              onPress={goBack}
              disabled={processing || switchingCamera}
            >
              <Ionicons
                name="arrow-back"
                size={22}
                color={COLORS.white}
              />
            </Pressable>

            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Scanner QR Code</Text>
              <Text style={styles.headerSubtitle}>
                {switchingCamera
                  ? 'Changement de caméra...'
                  : cameraFacing === 'back'
                    ? 'Caméra dorsale'
                    : 'Caméra frontale'}
              </Text>
            </View>

            {/* FRONT / BACK SWITCH */}
            <Pressable
              style={[
                styles.iconButton,
                switchingCamera && styles.iconButtonDisabled,
              ]}
              onPress={toggleCamera}
              disabled={!cameraReady || processing || switchingCamera}
            >
              {switchingCamera ? (
                <ActivityIndicator color={COLORS.white} size="small" />
              ) : (
                <Ionicons
                  name="camera-reverse-outline"
                  size={23}
                  color={COLORS.white}
                />
              )}
            </Pressable>

            {/* TORCH */}
            <Pressable
              style={[
                styles.iconButton,
                styles.torchButton,
                (switchingCamera || !cameraReady) &&
                  styles.iconButtonDisabled,
              ]}
              onPress={toggleTorch}
              disabled={!cameraReady || processing || switchingCamera}
            >
              <Ionicons
                name={torchEnabled ? 'flash' : 'flash-off-outline'}
                size={22}
                color={COLORS.white}
              />
            </Pressable>
          </View>
        </SafeAreaView>
      )}

      {/* ===============================================
          BOTTOM STATUS
      =============================================== */}

      {!cameraError && !cameraStuck && (
        <SafeAreaView style={styles.bottom} edges={['bottom']}>
          <View style={styles.statusCard}>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  status === 'success' && styles.dotSuccess,
                  status === 'error' && styles.dotError,
                ]}
              />
              <Text style={styles.statusTitle}>
                {switchingCamera
                  ? 'Changement de caméra'
                  : status === 'success'
                    ? 'Succès'
                    : status === 'error'
                      ? 'Échec'
                      : processing
                        ? 'Vérification en cours'
                        : cameraReady
                          ? 'Caméra prête'
                          : 'Initialisation caméra'}
              </Text>
            </View>

            <Text style={styles.message}>{message}</Text>

            {status === 'idle' && (
              <Text style={styles.instruction}>
                Placez le QR Code dans les quatre coins verts.
              </Text>
            )}

            {!!employeeName && (
              <View style={styles.employeeInfo}>
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color="#4ADE80"
                />
                <View style={styles.employeeText}>
                  <Text style={styles.employeeName}>{employeeName}</Text>
                  <Text style={styles.employeeCode}>
                    {employeeCode}
                    {lastAction
                      ? ` · ${
                          lastAction === 'check_in'
                            ? 'CHECK-IN'
                            : 'CHECK-OUT'
                        }`
                      : ''}
                  </Text>
                </View>
              </View>
            )}

            {!cameraReady && (
              <Text style={styles.cameraHint}>
                En attente de la caméra...
              </Text>
            )}

            {switchingCamera && (
              <Text style={styles.cameraHint}>
                Attendez la fin du changement de caméra.
              </Text>
            )}
          </View>

          <Pressable
            style={[
              styles.mainButton,
              (!cameraReady || processing || switchingCamera) &&
                styles.disabledButton,
            ]}
            onPress={() => {
              if (!processing && !switchingCamera) {
                setMessage('Placez le QR Code dans le cadre.');
              }
            }}
            disabled={!cameraReady || processing || switchingCamera}
          >
            <View style={styles.buttonContent}>
              {processing || switchingCamera ? (
                <ActivityIndicator color={COLORS.dark} />
              ) : (
                <Ionicons
                  name="qr-code-outline"
                  size={21}
                  color={COLORS.dark}
                />
              )}
              <Text style={styles.mainButtonText}>
                {switchingCamera
                  ? 'Changement de caméra...'
                  : processing
                    ? 'Traitement en cours...'
                    : 'Scanner automatiquement'}
              </Text>
            </View>
          </Pressable>
        </SafeAreaView>
      )}

      {/* ===============================================
          PROCESSING INDICATOR
      =============================================== */}

      {processing && (
        <View pointerEvents="none" style={styles.processingOverlay}>
          <View style={styles.processingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.processingText}>
              Enregistrement du pointage...
            </Text>
          </View>
        </View>
      )}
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
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },

  cameraLoading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    zIndex: 1,
  },

  cameraLoadingText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 14,
  },

  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },

  frame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    position: 'relative',
    backgroundColor: 'transparent',
    overflow: 'hidden',
    borderWidth: 0,
  },

  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: COLORS.laser,
    zIndex: 3,
  },

  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderTopLeftRadius: 15,
  },

  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderTopRightRadius: 15,
  },

  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderBottomLeftRadius: 15,
  },

  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderBottomRightRadius: 15,
  },

  laserLine: {
    position: 'absolute',
    top: 0,
    left: 4,
    right: 4,
    height: 2,
    backgroundColor: COLORS.laser,
    borderRadius: 5,
    zIndex: 2,
    shadowColor: COLORS.laser,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 6,
  },

  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 8,
  },

  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  torchButton: {
    marginLeft: 0,
  },

  iconButtonDisabled: {
    opacity: 0.4,
  },

  headerText: {
    flex: 1,
    alignItems: 'center',
  },

  headerTitle: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '900',
  },

  headerSubtitle: {
    color: COLORS.white,
    opacity: 0.8,
    fontSize: 11,
    marginTop: 3,
  },

  bottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },

  statusCard: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 14,
    marginBottom: 12,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 7,
  },

  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    marginRight: 9,
  },

  dotSuccess: {
    backgroundColor: COLORS.success,
  },

  dotError: {
    backgroundColor: COLORS.danger,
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
    color: COLORS.laser,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 7,
  },

  employeeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 9,
  },

  employeeText: {
    flex: 1,
  },

  employeeName: {
    color: '#4ADE80',
    fontWeight: '900',
    fontSize: 15,
  },

  employeeCode: {
    color: COLORS.white,
    fontSize: 11,
    marginTop: 3,
  },

  cameraHint: {
    color: COLORS.primary,
    fontSize: 11,
    marginTop: 7,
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

  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    zIndex: 4,
  },

  processingBox: {
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 24,
    paddingVertical: 21,
    borderRadius: 18,
    alignItems: 'center',
    elevation: 10,
  },

  processingText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 12,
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
    fontSize: 13,
    marginTop: 12,
    textAlign: 'center',
    lineHeight: 21,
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
    backgroundColor: COLORS.dark,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },
});