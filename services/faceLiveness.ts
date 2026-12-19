
/**
 * LIFE'S ART STAFF
 * FACE LIVENESS SERVICE
 *
 * Offline real-person verification:
 * 1. Calibrate neutral head position.
 * 2. Detect open eyes.
 * 3. Detect closed eyes.
 * 4. Confirm eye reopening (blink).
 * 5. Detect first head rotation.
 * 6. Confirm return to calibrated neutral position.
 * 7. Detect opposite head rotation.
 *
 * Compatible with ML Kit Face Detection.
 *
 * IMPORTANT:
 * Neutral head angle is calibrated automatically.
 * This avoids camera-angle offset problems.
 */

import { DetectedFace } from './faceDetection';

/* =====================================================
   TYPES
===================================================== */

export type LivenessAction =
  | 'WAITING'
  | 'BLINK'
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'RETURN_CENTER'
  | 'VERIFIED'
  | 'FAILED';

export type LivenessState = {
  action: LivenessAction;
  verified: boolean;
  message: string;
  startedAt: number;

  blinkDetected: boolean;
  leftTurnDetected: boolean;
  rightTurnDetected: boolean;

  eyesWereOpen: boolean;
  eyesWereClosed: boolean;

  // First detected rotation: -1 or 1.
  firstTurnDirection: -1 | 0 | 1;

  // Return to neutral position.
  centerReturned: boolean;
  centerFrames: number;

  // Automatic neutral-position calibration.
  neutralAngle: number | null;
  neutralSamples: number[];
  calibrationComplete: boolean;
};

export type LivenessConfig = {
  timeoutMs: number;
  eyeOpenThreshold: number;
  eyeClosedThreshold: number;
  headTurnThreshold: number;
};

/* =====================================================
   CONFIGURATION
===================================================== */

const DEFAULT_CONFIG: LivenessConfig = {
  timeoutMs: 180000,
  eyeOpenThreshold: 0.55,
  eyeClosedThreshold: 0.35,
  headTurnThreshold: 12,
};

/**
 * Number of initial angle samples used for calibration.
 */
const CALIBRATION_REQUIRED_FRAMES = 5;

/**
 * Maximum variation allowed during calibration.
 */
const CALIBRATION_MAX_VARIATION = 15;

/**
 * Center tolerance relative to the calibrated angle.
 */
const CENTER_THRESHOLD = 12;

/**
 * Number of consecutive center frames required.
 */
const CENTER_REQUIRED_FRAMES = 2;

/* =====================================================
   CREATE STATE
===================================================== */

export function createLivenessState(): LivenessState {
  return {
    action: 'WAITING',
    verified: false,
    message: 'Placez votre visage au centre de la caméra.',
    startedAt: Date.now(),

    blinkDetected: false,
    leftTurnDetected: false,
    rightTurnDetected: false,

    eyesWereOpen: false,
    eyesWereClosed: false,

    firstTurnDirection: 0,

    centerReturned: false,
    centerFrames: 0,

    neutralAngle: null,
    neutralSamples: [],
    calibrationComplete: false,
  };
}

/* =====================================================
   RESET STATE
===================================================== */

export function resetLivenessState(): LivenessState {
  return createLivenessState();
}

/* =====================================================
   CALIBRATION
===================================================== */

function calibrateNeutralPosition(
  state: LivenessState,
  angle: number,
): LivenessState {
  if (state.calibrationComplete) {
    return state;
  }

  const samples = [
    ...state.neutralSamples,
    angle,
  ];

  if (samples.length < CALIBRATION_REQUIRED_FRAMES) {
    return {
      ...state,
      neutralSamples: samples,
      action: 'WAITING',
      message:
        'Gardez votre visage bien en face de la caméra.',
    };
  }

  const minimum = Math.min(...samples);
  const maximum = Math.max(...samples);

  /**
   * If the head moves too much during calibration,
   * keep collecting stable samples.
   */
  if (
    maximum - minimum >
    CALIBRATION_MAX_VARIATION
  ) {
    return {
      ...state,
      neutralSamples: [],
      action: 'WAITING',
      message:
        'Stabilisez votre tête face à la caméra.',
    };
  }

  const average =
    samples.reduce(
      (sum, value) => sum + value,
      0,
    ) / samples.length;

  console.log('[LIVENESS] Neutral calibration completed:', {
    samples: samples.length,
    neutralAngle: average,
    minimum,
    maximum,
  });

  return {
    ...state,
    neutralSamples: samples,
    neutralAngle: average,
    calibrationComplete: true,
    action: 'BLINK',
    message:
      'Très bien ! Veuillez cligner des yeux une fois.',
  };
}

/* =====================================================
   UPDATE LIVENESS
===================================================== */

export function updateLiveness(
  state: LivenessState,
  face: DetectedFace,
  config: LivenessConfig = DEFAULT_CONFIG,
): LivenessState {

  // Verification already completed.
  if (state.verified || state.action === 'FAILED') {
    return state;
  }

  /* -------------------------------------------------
     TIMEOUT
  ------------------------------------------------- */

  if (
    Date.now() - state.startedAt >=
    config.timeoutMs
  ) {
    console.warn('[LIVENESS] Timeout:', {
      duration: Date.now() - state.startedAt,
      action: state.action,
      calibrationComplete: state.calibrationComplete,
      blinkDetected: state.blinkDetected,
      firstTurnDirection: state.firstTurnDirection,
      centerReturned: state.centerReturned,
    });

    return {
      ...state,
      action: 'FAILED',
      verified: false,
      message:
        'Temps écoulé. Veuillez recommencer la vérification.',
    };
  }

  let nextState: LivenessState = { ...state };

  /* =================================================
     STEP 1: CALIBRATE NEUTRAL HEAD POSITION
  ================================================= */

  const rawAngle = face.headEulerAngleY;

  if (
    typeof rawAngle !== 'number' ||
    !Number.isFinite(rawAngle)
  ) {
    return {
      ...nextState,
      action: nextState.calibrationComplete
        ? nextState.action
        : 'WAITING',
      message:
        'Impossible de détecter votre position. Regardez directement la caméra.',
    };
  }

  if (!nextState.calibrationComplete) {
    nextState = calibrateNeutralPosition(
      nextState,
      rawAngle,
    );

    if (!nextState.calibrationComplete) {
      return nextState;
    }
  }

  /**
   * Use the calibrated neutral angle instead of
   * assuming that the camera center is always 0°.
   */
  const neutralAngle =
    nextState.neutralAngle ?? 0;

  const angle = rawAngle - neutralAngle;

  const threshold = config.headTurnThreshold;

  console.log('[LIVENESS] Relative head angle:', {
    rawAngle,
    neutralAngle,
    relativeAngle: angle,
    action: nextState.action,
  });

  /* =================================================
     STEP 2: BLINK DETECTION
  ================================================= */

  if (!nextState.blinkDetected) {

    const leftEye = face.leftEyeOpenProbability;
    const rightEye = face.rightEyeOpenProbability;

    const eyesAvailable =
      typeof leftEye === 'number' &&
      typeof rightEye === 'number' &&
      Number.isFinite(leftEye) &&
      Number.isFinite(rightEye);

    if (!eyesAvailable) {
      return {
        ...nextState,
        action: 'BLINK',
        message:
          'Impossible de détecter vos yeux. Regardez directement la caméra.',
      };
    }

    const eyesOpen =
      leftEye >= config.eyeOpenThreshold &&
      rightEye >= config.eyeOpenThreshold;

    const eyesClosed =
      leftEye <= config.eyeClosedThreshold &&
      rightEye <= config.eyeClosedThreshold;

    // Wait for initially open eyes.
    if (!nextState.eyesWereOpen) {

      if (eyesOpen) {
        nextState.eyesWereOpen = true;
        nextState.action = 'BLINK';
        nextState.message =
          'Très bien ! Veuillez cligner des yeux une fois.';
      } else {
        nextState.action = 'BLINK';
        nextState.message =
          'Ouvrez bien les yeux et regardez la caméra.';
      }

      return nextState;
    }

    // Detect eye closure.
    if (!nextState.eyesWereClosed) {

      if (eyesClosed) {
        nextState.eyesWereClosed = true;
        nextState.action = 'BLINK';
        nextState.message =
          'Clignement détecté. Rouvrez les yeux.';
      } else {
        nextState.action = 'BLINK';
        nextState.message =
          'Veuillez cligner des yeux une fois.';
      }

      return nextState;
    }

    // Confirm eye reopening.
    if (eyesOpen) {

      nextState.blinkDetected = true;
      nextState.action = 'TURN_LEFT';

      nextState.message =
        'Très bien ! Tournez lentement la tête vers la gauche ou vers la droite.';

      console.log('[LIVENESS] Blink verified');

      return nextState;
    }

    nextState.action = 'BLINK';
    nextState.message = 'Rouvrez les yeux.';

    return nextState;
  }

  /* =================================================
     STEP 3: FIRST HEAD ROTATION
  ================================================= */

  if (nextState.firstTurnDirection === 0) {

    if (angle <= -threshold) {

      nextState.firstTurnDirection = -1;
      nextState.leftTurnDetected = true;

      nextState.action = 'RETURN_CENTER';
      nextState.centerReturned = false;
      nextState.centerFrames = 0;

      nextState.message =
        'Très bien ! Revenez lentement face à la caméra.';

      console.log('[LIVENESS] First turn detected:', {
        direction: 'LEFT',
        relativeAngle: angle,
      });

      return nextState;
    }

    if (angle >= threshold) {

      nextState.firstTurnDirection = 1;
      nextState.rightTurnDetected = true;

      nextState.action = 'RETURN_CENTER';
      nextState.centerReturned = false;
      nextState.centerFrames = 0;

      nextState.message =
        'Très bien ! Revenez lentement face à la caméra.';

      console.log('[LIVENESS] First turn detected:', {
        direction: 'RIGHT',
        relativeAngle: angle,
      });

      return nextState;
    }

    nextState.action = 'TURN_LEFT';
    nextState.message =
      'Tournez lentement la tête vers la gauche ou vers la droite.';

    return nextState;
  }

  /* =================================================
     STEP 4: RETURN TO CALIBRATED CENTER
  ================================================= */

  if (!nextState.centerReturned) {

    if (Math.abs(angle) <= CENTER_THRESHOLD) {

      nextState.centerFrames++;

      if (
        nextState.centerFrames >=
        CENTER_REQUIRED_FRAMES
      ) {

        nextState.centerReturned = true;

        nextState.action =
          nextState.firstTurnDirection === -1
            ? 'TURN_RIGHT'
            : 'TURN_LEFT';

        nextState.message =
          'Parfait ! Tournez lentement la tête dans l’autre sens.';

        console.log('[LIVENESS] Center return confirmed:', {
          relativeAngle: angle,
          centerFrames: nextState.centerFrames,
          neutralAngle,
        });

        return nextState;
      }

      nextState.action = 'RETURN_CENTER';

      nextState.message =
        'Revenez face à la caméra et maintenez cette position.';

      return nextState;
    }

    // Reset consecutive neutral frames when outside center.
    nextState.centerFrames = 0;

    nextState.action = 'RETURN_CENTER';

    nextState.message =
      'Revenez lentement face à la caméra.';

    return nextState;
  }

  /* =================================================
     STEP 5: SECOND ROTATION - OPPOSITE DIRECTION
  ================================================= */

  if (nextState.firstTurnDirection === -1) {

    if (angle >= threshold) {

      nextState.rightTurnDetected = true;

      console.log('[LIVENESS] Opposite turn detected:', {
        direction: 'RIGHT',
        relativeAngle: angle,
      });

    } else {

      nextState.action = 'TURN_RIGHT';

      nextState.message =
        'Tournez lentement la tête dans l’autre sens.';

      return nextState;
    }

  } else {

    if (angle <= -threshold) {

      nextState.leftTurnDetected = true;

      console.log('[LIVENESS] Opposite turn detected:', {
        direction: 'LEFT',
        relativeAngle: angle,
      });

    } else {

      nextState.action = 'TURN_LEFT';

      nextState.message =
        'Tournez lentement la tête dans l’autre sens.';

      return nextState;
    }
  }

  /* =================================================
     STEP 6: FINAL VALIDATION
  ================================================= */

  if (
    nextState.blinkDetected &&
    nextState.leftTurnDetected &&
    nextState.rightTurnDetected &&
    nextState.centerReturned &&
    nextState.calibrationComplete
  ) {

    nextState.action = 'VERIFIED';
    nextState.verified = true;

    nextState.message =
      'Vérification réussie. Vous êtes bien une personne réelle.';

    console.log('[LIVENESS] VERIFIED:', {
      blink: nextState.blinkDetected,
      left: nextState.leftTurnDetected,
      right: nextState.rightTurnDetected,
      centerReturned: nextState.centerReturned,
      neutralAngle: nextState.neutralAngle,
    });

    return nextState;
  }

  return nextState;
}

/* =====================================================
   CHECK VERIFICATION
===================================================== */

export function isLivenessVerified(
  state: LivenessState,
): boolean {

  return (
    state.verified === true &&
    state.action === 'VERIFIED' &&
    state.blinkDetected === true &&
    state.leftTurnDetected === true &&
    state.rightTurnDetected === true &&
    state.centerReturned === true &&
    state.calibrationComplete === true
  );
}
