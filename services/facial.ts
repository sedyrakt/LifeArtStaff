/**
 * LIFE'S ART STAFF
 * FACIAL SERVICE
 *
 * Central exports for facial recognition.
 * File: services/facial.ts
 */

export {
  detectFaces,
  detectSingleFace,
  isFaceFrameValid,
  getFaceDetectionMessage,
} from './faceDetection';

export type {
  DetectedFace,
  FacePoint,
  FaceDetectorLike,
  FaceDetectionResult,
  FaceDetectionOptions,
} from './faceDetection';

export {
  validateFace,
  validateFaceSize,
  validateFacePosition,
  validateEyesOpen,
} from './faceValidation';

export type {
  FaceValidationResult,
  FaceValidationConfig,
} from './faceValidation';

export {
  generateFaceEmbedding,
  selfTestSamePerson,
  resetFaceModel,
  isFaceModelLoaded,
} from './faceEmbedding';

export {
  compareFaces,
  cosineSimilarity,
  validateEmbedding,
  parseFaceTemplate,
  serializeFaceTemplate,
  FACE_MATCH_THRESHOLD,
  FACE_EMBEDDING_SIZE,
} from './faceComparison';

export type {
  FaceEmbedding,
  FaceComparisonResult,
} from './faceComparison';

export {
  createLivenessState,
  resetLivenessState,
  updateLiveness,
  isLivenessVerified,
} from './faceLiveness';

export type {
  LivenessState,
  LivenessAction,
  LivenessConfig,
} from './faceLiveness';

export {
  FACE_CAMERA_CONFIG,
  FACE_LIVENESS_CAMERA_CONFIG,
  validateCameraPermission,
  getCameraPermissionMessage,
  validateCapturedPhoto,
  getCameraCaptureQuality,
} from './faceCamera';

export {
  registerFacialAttendance,
  identifyEmployeeByFace,
  getAttendanceDate,
} from './facialAttendance';

export type {
  FacialEmployee,
  FacialAttendanceAdapter,
  FacialAttendanceResult,
} from './facialAttendance';