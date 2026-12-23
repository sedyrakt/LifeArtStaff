
/**
 * LIFE'S ART STAFF
 * FACE DETECTOR HOOK
 *
 * ML Kit Face Detection v5
 * hooks/useFaceDetector.ts
 */

import { useFaceDetection } from '@infinitered/react-native-mlkit-face-detection';

export function useFaceDetector() {
  const detector = useFaceDetection();

  return detector ?? null;
}
