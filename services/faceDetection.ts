/**
 * LIFE'S ART STAFF
 * FACE DETECTION SERVICE
 *
 * ML Kit Face Detection — Android
 * File: services/faceDetection.ts
 */

export type FacePoint = { x: number; y: number };

export type DetectedFace = {
  frame: {
    origin: FacePoint;
    size: { width: number; height: number };
  };

  leftEyePosition?: FacePoint;
  rightEyePosition?: FacePoint;

  leftEyeOpenProbability?: number;
  rightEyeOpenProbability?: number;

  headEulerAngleX?: number;
  headEulerAngleY?: number;
  headEulerAngleZ?: number;

  hasLeftEyeOpenProbability?: boolean;
  hasRightEyeOpenProbability?: boolean;
  hasHeadEulerAngleY?: boolean;
};

export type FaceDetectionOptions = {
  minFaceSize?: number;
  requireSingleFace?: boolean;
  verbose?: boolean;
};

export type FaceDetectionResult = {
  success: boolean;
  faces: DetectedFace[];
  message?: string;
};

export type FaceDetectorLike = {
  detectFaces: (imageUri: string) => Promise<any>;
};

type MLKitPoint = { x?: unknown; y?: unknown } | null;

type MLKitFaceLandmark = {
  type?: string | number;
  position?: MLKitPoint;
} | null;

type MLKitFace = {
  frame?: {
    origin?: { x?: unknown; y?: unknown };
    size?: {
      x?: unknown;
      y?: unknown;
      width?: unknown;
      height?: unknown;
    };
  };
  landmarks?: MLKitFaceLandmark[] | null;
  leftEyePosition?: MLKitPoint;
  rightEyePosition?: MLKitPoint;
  leftEyeOpenProbability?: number | null;
  rightEyeOpenProbability?: number | null;
  headEulerAngleX?: number | null;
  headEulerAngleY?: number | null;
  headEulerAngleZ?: number | null;
  hasLeftEyeOpenProbability?: boolean;
  hasRightEyeOpenProbability?: boolean;
  hasHeadEulerAngleY?: boolean;
};

type MLKitResult = {
  success?: boolean;
  faces?: MLKitFace[];
  error?: string | null;
};

function validNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toFiniteNumber(value: unknown): number | undefined {
  if (validNumber(value)) return value;

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function extractPoint(point: MLKitPoint | undefined): FacePoint | undefined {
  if (!point) return undefined;

  const x = toFiniteNumber(point.x);
  const y = toFiniteNumber(point.y);

  if (x === undefined || y === undefined) return undefined;

  return { x, y };
}

function normalizeLandmarkType(type: string | number | undefined): string {
  return String(type ?? '')
    .replace(/[_\s-]/g, '')
    .toLowerCase();
}

function extractEyePosition(
  landmarks: MLKitFaceLandmark[] | null | undefined,
  eyeType: 'leftEye' | 'rightEye',
): FacePoint | undefined {
  if (!Array.isArray(landmarks)) return undefined;

  const targetTypes =
    eyeType === 'leftEye' ? ['4', 'lefteye'] : ['10', 'righteye'];

  for (const landmark of landmarks) {
    if (!landmark) continue;

    const type = normalizeLandmarkType(landmark.type);
    if (!targetTypes.includes(type)) continue;

    const position = extractPoint(landmark.position);
    if (position) return position;
  }

  return undefined;
}

function extractFrame(face: MLKitFace): DetectedFace['frame'] | undefined {
  const origin = face.frame?.origin;
  const size = face.frame?.size;

  if (!origin || !size) return undefined;

  const x = toFiniteNumber(origin.x);
  const y = toFiniteNumber(origin.y);
  const width = toFiniteNumber(size.width) ?? toFiniteNumber(size.x);
  const height = toFiniteNumber(size.height) ?? toFiniteNumber(size.y);

  if (
    x === undefined ||
    y === undefined ||
    width === undefined ||
    height === undefined ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }

  return { origin: { x, y }, size: { width, height } };
}

function extractProbability(
  value: number | null | undefined,
): number | undefined {
  if (!validNumber(value)) return undefined;
  if (value < 0 || value > 1) return undefined;
  return value;
}

function extractAngle(value: number | null | undefined): number | undefined {
  return validNumber(value) ? value : undefined;
}

function createDetectedFace(face: MLKitFace): DetectedFace | undefined {
  const frame = extractFrame(face);
  if (!frame) return undefined;

  const leftEyePosition =
    extractEyePosition(face.landmarks, 'leftEye') ??
    extractPoint(face.leftEyePosition);

  const rightEyePosition =
    extractEyePosition(face.landmarks, 'rightEye') ??
    extractPoint(face.rightEyePosition);

  const leftEyeOpenProbability = extractProbability(
    face.leftEyeOpenProbability,
  );
  const rightEyeOpenProbability = extractProbability(
    face.rightEyeOpenProbability,
  );

  const headEulerAngleX = extractAngle(face.headEulerAngleX);
  const headEulerAngleY = extractAngle(face.headEulerAngleY);
  const headEulerAngleZ = extractAngle(face.headEulerAngleZ);

  return {
    frame,
    leftEyePosition,
    rightEyePosition,
    leftEyeOpenProbability,
    rightEyeOpenProbability,
    headEulerAngleX,
    headEulerAngleY,
    headEulerAngleZ,
    hasLeftEyeOpenProbability:
      face.hasLeftEyeOpenProbability ?? leftEyeOpenProbability !== undefined,
    hasRightEyeOpenProbability:
      face.hasRightEyeOpenProbability ?? rightEyeOpenProbability !== undefined,
    hasHeadEulerAngleY:
      face.hasHeadEulerAngleY ?? headEulerAngleY !== undefined,
  };
}

/**
 * Hamarino fa lehibe sy marina ny frame an'ny tarehy.
 * (Efa nampiasain'ny faceValidation.ts fa tsy mbola nisy teto.)
 */
export function isFaceFrameValid(
  face: DetectedFace | null | undefined,
  options: { minFaceWidth?: number; minFaceHeight?: number } = {},
): boolean {
  if (!face || !face.frame) return false;

  const { origin, size } = face.frame;
  const minW = options.minFaceWidth ?? 80;
  const minH = options.minFaceHeight ?? 80;

  return (
    validNumber(origin?.x) &&
    validNumber(origin?.y) &&
    validNumber(size?.width) &&
    validNumber(size?.height) &&
    size.width >= minW &&
    size.height >= minH
  );
}

/**
 * Hamoaka message mazava avy amin'ny valin'ny detection.
 */
export function getFaceDetectionMessage(
  result: FaceDetectionResult | null | undefined,
): string {
  if (!result) return 'Aucun résultat de détection.';
  if (result.message) return result.message;
  if (result.success) return 'Visage détecté.';
  return 'Aucun visage détecté.';
}

export async function detectFaces(
  detector: FaceDetectorLike | any,
  imageUri: string,
  options: FaceDetectionOptions = {},
): Promise<FaceDetectionResult> {
  try {
    if (!detector) {
      throw new Error('ML Kit detector indisponible.');
    }

    if (typeof detector.detectFaces !== 'function') {
      throw new Error('La méthode detectFaces() est indisponible.');
    }

    if (typeof imageUri !== 'string' || !imageUri.trim()) {
      throw new Error('Image URI manquante.');
    }

    const result: MLKitResult = await detector.detectFaces(imageUri);

    if (!result) {
      throw new Error('ML Kit n’a retourné aucun résultat.');
    }

    if (result.error) {
      throw new Error(result.error);
    }

    const rawFaces = Array.isArray(result.faces) ? result.faces : [];
    const verbose = options.verbose === true;

    const validFaces: DetectedFace[] = [];

    for (let index = 0; index < rawFaces.length; index++) {
      const rawFace = rawFaces[index];
      if (!rawFace) continue;

      const normalizedFace = createDetectedFace(rawFace);

      if (!normalizedFace) {
        console.warn('[FaceDetection] Invalid face frame:', rawFace.frame);
        continue;
      }

      if (options.minFaceSize !== undefined) {
        if (
          normalizedFace.frame.size.width < options.minFaceSize ||
          normalizedFace.frame.size.height < options.minFaceSize
        ) {
          continue;
        }
      }

      validFaces.push(normalizedFace);
    }

    if (verbose) {
      console.log('[FaceDetection]', {
        raw: rawFaces.length,
        valid: validFaces.length,
      });
    }

    if (validFaces.length === 0) {
      return {
        success: false,
        faces: [],
        message:
          'Aucun visage détecté. Essayez une photo nette, de face et bien éclairée.',
      };
    }

    const requireSingleFace = options.requireSingleFace !== false;

    if (requireSingleFace && validFaces.length !== 1) {
      return {
        success: false,
        faces: validFaces,
        message:
          'Plusieurs visages détectés. Une seule personne doit être visible.',
      };
    }

    return { success: true, faces: validFaces };
  } catch (error) {
    console.error('[FaceDetection] Error:', error);

    throw new Error(
      error instanceof Error
        ? error.message
        : 'Erreur pendant la détection faciale.',
    );
  }
}

/**
 * Mamerina tarehy iray ihany, na mandefa error mazava.
 */
export async function detectSingleFace(
  detector: FaceDetectorLike | any,
  imageUri: string,
  options: FaceDetectionOptions = {},
): Promise<DetectedFace> {
  const result = await detectFaces(detector, imageUri, {
    ...options,
    requireSingleFace: true,
  });

  if (!result.success || result.faces.length !== 1) {
    throw new Error(getFaceDetectionMessage(result));
  }

  return result.faces[0];
}