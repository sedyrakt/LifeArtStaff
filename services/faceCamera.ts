
/**
 * LIFE'S ART STAFF
 * SERVICE DE LA CAMÉRA FACIALE
 * services/faceCamera.ts
 */

export const FACE_CAMERA_CONFIG = {
  facing: 'front' as const,
  mode: 'picture' as const,
  mirror: true,
  quality: 0.9,
  skipProcessing: false,
};

export const FACE_LIVENESS_CAMERA_CONFIG = {
  facing: 'front' as const,
  mode: 'picture' as const,
  mirror: true,
  quality: 0.2,
  skipProcessing: false,
};

export type CameraPermissionStatus = {
  granted: boolean;
  canAskAgain?: boolean;
};

/**
 * Vérifier l'autorisation d'accès à la caméra.
 */
export function validateCameraPermission(
  permission: CameraPermissionStatus | null | undefined,
): boolean {
  return permission?.granted === true;
}

/**
 * Message d'erreur relatif à l'autorisation de la caméra.
 */
export function getCameraPermissionMessage(
  permission: CameraPermissionStatus | null | undefined,
): string {
  if (!permission) {
    return "L'autorisation d'accès à la caméra n'a pas encore été vérifiée.";
  }

  if (!permission.granted) {
    return permission.canAskAgain === false
      ? "Veuillez autoriser l'accès à la caméra dans les paramètres de votre appareil."
      : "L'autorisation d'accès à la caméra est nécessaire.";
  }

  return "L'accès à la caméra est autorisé.";
}

/**
 * Vérifier l'URI de la photo capturée.
 */
export function validateCapturedPhoto(
  uri: string | null | undefined,
): boolean {
  return (
    typeof uri === 'string' &&
    uri.trim().length > 0
  );
}

/**
 * Retourner la qualité de capture de la caméra.
 */
export function getCameraCaptureQuality(
  purpose: 'liveness' | 'recognition',
): number {
  return purpose === 'liveness'
    ? FACE_LIVENESS_CAMERA_CONFIG.quality
    : FACE_CAMERA_CONFIG.quality;
}
