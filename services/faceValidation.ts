/**
 * LIFE'S ART STAFF
 * FACE VALIDATION SERVICE
 * services/faceValidation.ts
 */

import {
  DetectedFace,
  isFaceFrameValid,
} from './faceDetection';

export type FaceValidationResult = {
  valid: boolean;
  message: string;
};

export type FaceValidationConfig = {
  minFaceWidth: number;
  minFaceHeight: number;
  maxHeadRotation: number;
  maxHeadTilt: number;
  minEyeOpenProbability: number;
};

const DEFAULT_CONFIG: FaceValidationConfig = {
  minFaceWidth: 80,
  minFaceHeight: 80,
  maxHeadRotation: 25,
  maxHeadTilt: 20,
  minEyeOpenProbability: 0.35,
};

/**
 * Check if face is large enough.
 */
export function validateFaceSize(
  face: DetectedFace,
): FaceValidationResult {
  if (!isFaceFrameValid(face, {
    minFaceWidth: DEFAULT_CONFIG.minFaceWidth,
    minFaceHeight: DEFAULT_CONFIG.minFaceHeight,
  })) {
    return {
      valid: false,
      message: 'Manatona kely ny caméra azafady.',
    };
  }

  return {
    valid: true,
    message: 'Haben’ny tarehy mety.',
  };
}

/**
 * Check head rotation.
 */
export function validateFacePosition(
  face: DetectedFace,
): FaceValidationResult {
  const rotationY = Math.abs(face.headEulerAngleY ?? 0);
  const rotationX = Math.abs(face.headEulerAngleX ?? 0);
  const rotationZ = Math.abs(face.headEulerAngleZ ?? 0);

  if (rotationY > DEFAULT_CONFIG.maxHeadRotation) {
    return {
      valid: false,
      message: 'Atodiho mahitsy manoloana ny caméra ny lohanao.',
    };
  }

  if (rotationX > DEFAULT_CONFIG.maxHeadRotation) {
    return {
      valid: false,
      message: 'Aza asandratra na ampidinina loatra ny lohanao.',
    };
  }

  if (rotationZ > DEFAULT_CONFIG.maxHeadTilt) {
    return {
      valid: false,
      message: 'Ataovy mahitsy ny lohanao.',
    };
  }

  return {
    valid: true,
    message: 'Tsara ny toerana misy ny tarehy.',
  };
}

/**
 * Check whether both eyes are sufficiently open.
 */
export function validateEyesOpen(
  face: DetectedFace,
): FaceValidationResult {
  const left = face.leftEyeOpenProbability;
  const right = face.rightEyeOpenProbability;

  // Some models may not return eye probabilities.
  if (left === undefined || right === undefined) {
    return {
      valid: true,
      message: 'Tsy misy eye probability azo ampiasaina.',
    };
  }

  if (
    left < DEFAULT_CONFIG.minEyeOpenProbability ||
    right < DEFAULT_CONFIG.minEyeOpenProbability
  ) {
    return {
      valid: false,
      message: 'Sokafy tsara ny masonao.',
    };
  }

  return {
    valid: true,
    message: 'Maso misokatra tsara.',
  };
}

/**
 * Run all normal face validations.
 */
export function validateFace(
  face: DetectedFace,
): FaceValidationResult {
  const checks = [
    validateFaceSize(face),
    validateFacePosition(face),
    validateEyesOpen(face),
  ];

  const failed = checks.find(check => !check.valid);

  if (failed) {
    return failed;
  }

  return {
    valid: true,
    message: 'Voamarina tsara ny kalitaon’ny tarehy.',
  };
}