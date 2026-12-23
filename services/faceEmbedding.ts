import { loadTensorflowModel } from 'react-native-fast-tflite';
import { Asset } from 'expo-asset';
import * as ImageManipulator from 'expo-image-manipulator';
import jpeg from 'jpeg-js';
import { decode as base64Decode } from 'base-64';

import type { DetectedFace } from './faceDetection';
import {
  FaceEmbedding,
  FACE_EMBEDDING_SIZE,
  compareFaces,
} from './faceComparison';

const IMAGE_SIZE = 112;
const CHANNELS = 3;
const PLANE_SIZE = IMAGE_SIZE * IMAGE_SIZE;
const MODEL_INPUT_SIZE = CHANNELS * PLANE_SIZE;
const MODEL_INPUT_COUNT = 2;
const MODEL_OUTPUT_COUNT = 2;
const MODEL_OUTPUT_SIZE = FACE_EMBEDDING_SIZE * MODEL_OUTPUT_COUNT;

const INPUT_NORMALIZATION: 'raw' | 'symmetric' = 'raw';

const ENABLE_ALIGNMENT = true;
const MIN_EYE_DISTANCE = 8;
const ALIGN_ROTATION_THRESHOLD = 3;
const MAX_SAFE_ROTATION = 35;
const CROP_MARGIN = 0.15;

const MODEL_PATH = require('../models/face_recognizer.tflite');

type InputLayout = 'NCHW' | 'NHWC';

let loadedModel: any = null;
let loadingPromise: any = null;
let inputLayout: InputLayout = 'NCHW';

function detectLayout(model: any): InputLayout {
  try {
    const shape = model?.inputs?.[0]?.shape;
    if (Array.isArray(shape) && shape.length === 4) {
      if (shape[3] === 3 && shape[1] !== 3) return 'NHWC';
      if (shape[1] === 3) return 'NCHW';
    }
  } catch {
  }
  return 'NCHW';
}

function isValidUri(uri: unknown): uri is string {
  return (
    typeof uri === 'string' &&
    (uri.startsWith('file://') ||
      uri.startsWith('http://') ||
      uri.startsWith('https://'))
  );
}

async function resolveModelSources(): Promise<any[]> {
  const candidates: any[] = [];

  try {
    const asset = Asset.fromModule(MODEL_PATH);
    await asset.downloadAsync();

    const resolvedUri = asset.localUri || asset.uri;
    if (isValidUri(resolvedUri)) {
      candidates.push({ url: resolvedUri });
      candidates.push(resolvedUri);
    }
  } catch (err) {
    console.warn('[FaceEmbedding] Échec extraction expo-asset :', err);
  }

  candidates.push(MODEL_PATH);
  return candidates;
}

async function invokeLoadModel(source: any): Promise<any> {
  try {
    return await loadTensorflowModel(source);
  } catch {
    return await loadTensorflowModel(source, []);
  }
}

async function loadFaceModel(): Promise<any> {
  if (loadedModel) return loadedModel;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const candidates = await resolveModelSources();
      let model: any = null;
      let lastError: unknown = null;

      for (const source of candidates) {
        try {
          model = await invokeLoadModel(source);
          if (model && typeof model.run === 'function') {
            break;
          }
        } catch (err) {
          lastError = err;
        }
      }

      if (!model || typeof model.run !== 'function') {
        throw (
          lastError ||
          new Error("Impossible de charger le modèle face_recognizer.tflite.")
        );
      }

      inputLayout = detectLayout(model);

      console.log('[FaceEmbedding] Modèle chargé.', {
        layout: inputLayout,
        normalization: INPUT_NORMALIZATION,
        inputs: JSON.stringify(model.inputs),
        outputs: JSON.stringify(model.outputs),
      });

      loadedModel = model;
      return model;
    } catch (error) {
      loadedModel = null;
      loadingPromise = null;
      console.error('[FaceEmbedding] Erreur de chargement du modèle :', error);
      throw error;
    }
  })();

  return loadingPromise;
}

function validateFace(face: DetectedFace): void {
  if (!face || !face.frame) {
    throw new Error("Aucune image de visage détectée.");
  }

  const { origin, size } = face.frame;

  if (
    !Number.isFinite(origin?.x) ||
    !Number.isFinite(origin?.y) ||
    !Number.isFinite(size?.width) ||
    !Number.isFinite(size?.height)
  ) {
    throw new Error("Les coordonnées du visage sont invalides.");
  }

  if (size.width <= 0 || size.height <= 0) {
    throw new Error("La taille du visage est invalide.");
  }
}

async function getImageSize(imageUri: string) {
  const info = await ImageManipulator.manipulateAsync(imageUri, [], {});
  return { width: info.width, height: info.height };
}

function clampOrigin(center: number, size: number, max: number): number {
  const raw = Math.floor(center - size / 2);
  return Math.min(Math.max(0, raw), Math.max(0, max - size));
}

async function toBase64Square(
  uri: string,
  actions: ImageManipulator.Action[],
): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [...actions, { resize: { width: IMAGE_SIZE, height: IMAGE_SIZE } }],
    {
      compress: 1,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    },
  );

  if (!result.base64) {
    throw new Error("Impossible d'obtenir les données Base64 de l'image du visage.");
  }

  return result.base64;
}

async function cropFace(
  imageUri: string,
  face: DetectedFace,
): Promise<string> {
  validateFace(face);

  const frame = face.frame;
  const { width: imgW, height: imgH } = await getImageSize(imageUri);

  if (ENABLE_ALIGNMENT && face.leftEyePosition && face.rightEyePosition) {
    const eye1 = face.leftEyePosition;
    const eye2 = face.rightEyePosition;

    const screenLeftEye = eye1.x < eye2.x ? eye1 : eye2;
    const screenRightEye = eye1.x < eye2.x ? eye2 : eye1;

    const dx = screenRightEye.x - screenLeftEye.x;
    const dy = screenRightEye.y - screenLeftEye.y;
    const eyeDist = Math.hypot(dx, dy);

    if (eyeDist >= MIN_EYE_DISTANCE) {
      const cropSize = Math.min(
        Math.max(Math.floor(eyeDist * 2.6), 60),
        imgW,
        imgH,
      );

      const eyeCenterX = (screenLeftEye.x + screenRightEye.x) / 2;
      const eyeCenterY = (screenLeftEye.y + screenRightEye.y) / 2;

      const faceCenterX = eyeCenterX;
      const faceCenterY = eyeCenterY + eyeDist * 0.35;

      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const rotateAmount =
        Math.abs(angleDeg) <= MAX_SAFE_ROTATION ? -angleDeg : 0;

      const needsRotate = Math.abs(rotateAmount) > ALIGN_ROTATION_THRESHOLD;

      let base64: string;

      if (!needsRotate) {
        base64 = await toBase64Square(imageUri, [
          {
            crop: {
              originX: clampOrigin(faceCenterX, cropSize, imgW),
              originY: clampOrigin(faceCenterY, cropSize, imgH),
              width: cropSize,
              height: cropSize,
            },
          },
        ]);
      } else {
        const bigSize = Math.min(Math.ceil(cropSize * 1.5), imgW, imgH);

        const stage1 = await ImageManipulator.manipulateAsync(
          imageUri,
          [
            {
              crop: {
                originX: clampOrigin(faceCenterX, bigSize, imgW),
                originY: clampOrigin(faceCenterY, bigSize, imgH),
                width: bigSize,
                height: bigSize,
              },
            },
            { rotate: rotateAmount },
          ],
          { compress: 1, format: ImageManipulator.SaveFormat.JPEG },
        );

        const side = Math.min(cropSize, stage1.width, stage1.height);

        base64 = await toBase64Square(stage1.uri, [
          {
            crop: {
              originX: Math.max(0, Math.floor((stage1.width - side) / 2)),
              originY: Math.max(0, Math.floor((stage1.height - side) / 2)),
              width: side,
              height: side,
            },
          },
        ]);
      }

      console.log('[FaceEmbedding] Recadrage aligné :', {
        image: imgW + 'x' + imgH,
        eyeDist: Number(eyeDist.toFixed(1)),
        cropSize,
        rotation: Number(rotateAmount.toFixed(1)),
      });

      return base64;
    }
  }

  const marginX = frame.size.width * CROP_MARGIN;
  const marginY = frame.size.height * CROP_MARGIN;

  const originX = Math.min(
    Math.max(0, Math.floor(frame.origin.x - marginX)),
    imgW - 1,
  );
  const originY = Math.min(
    Math.max(0, Math.floor(frame.origin.y - marginY)),
    imgH - 1,
  );
  const width = Math.max(
    1,
    Math.min(Math.floor(frame.size.width + 2 * marginX), imgW - originX),
  );
  const height = Math.max(
    1,
    Math.min(Math.floor(frame.size.height + 2 * marginY), imgH - originY),
  );

  console.log('[FaceEmbedding] Recadrage de secours (sans alignement) :', {
    image: imgW + 'x' + imgH,
    originX,
    originY,
    width,
    height,
  });

  return toBase64Square(imageUri, [
    { crop: { originX, originY, width, height } },
  ]);
}

function decodeBase64(base64: string): Uint8Array {
  const binary = base64Decode(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizePixel(v: number): number {
  return INPUT_NORMALIZATION === 'symmetric' ? (v - 127.5) / 128 : v;
}

async function preprocessFace(
  imageUri: string,
  face: DetectedFace,
) {
  const base64 = await cropFace(imageUri, face);
  const bytes = decodeBase64(base64);
  const decoded = jpeg.decode(bytes, { useTArray: true });

  if (decoded.width !== IMAGE_SIZE || decoded.height !== IMAGE_SIZE) {
    throw new Error(
      "Dimensions de l'image invalides : " +
        decoded.width +
        'x' +
        decoded.height +
        '. Dimensions requises : ' +
        IMAGE_SIZE +
        'x' +
        IMAGE_SIZE +
        '.',
    );
  }

  const input = new Float32Array(MODEL_INPUT_SIZE);

  for (let y = 0; y < IMAGE_SIZE; y++) {
    for (let x = 0; x < IMAGE_SIZE; x++) {
      const pixelIndex = (y * IMAGE_SIZE + x) * 4;
      const pos = y * IMAGE_SIZE + x;

      const red = normalizePixel(decoded.data[pixelIndex]);
      const green = normalizePixel(decoded.data[pixelIndex + 1]);
      const blue = normalizePixel(decoded.data[pixelIndex + 2]);

      if (inputLayout === 'NHWC') {
        const o = pos * 3;
        input[o] = red;
input[o + 1] = green;
input[o + 2] = blue;
} else {
input[pos] = red;
input[PLANE_SIZE + pos] = green;
input[PLANE_SIZE * 2 + pos] = blue;
}
}
}
return input;
}
function toArrayBuffer(data: Float32Array): ArrayBuffer {
return data.buffer.slice(
data.byteOffset,
data.byteOffset + data.byteLength,
) as ArrayBuffer;
}
function outputToFloat32(output: any): Float32Array {
if (output instanceof Float32Array) return output;
if (output instanceof ArrayBuffer) {
if (output.byteLength % 4 !== 0) {
throw new Error("Le buffer de sortie est invalide.");
}
return new Float32Array(output);
}
if (ArrayBuffer.isView(output)) {
if (output.byteLength % 4 !== 0) {
throw new Error("Le tenseur de sortie est invalide.");
}
return new Float32Array(
output.buffer,
output.byteOffset,
output.byteLength / 4,
);
}
throw new Error("Le format de sortie TFLite est inconnu.");
}
function normalizeEmbedding(values: Float32Array): FaceEmbedding {
if (values.length !== FACE_EMBEDDING_SIZE) {
throw new Error(
'Les dimensions de sortie ne correspondent pas : ' +
values.length +
'. Dimensions requises : ' +
FACE_EMBEDDING_SIZE +
'.',
);
}
let sum = 0;
for (let i = 0; i < values.length; i++) {
const v = values[i];
if (!Number.isFinite(v)) {
throw new Error("L'embedding contient une valeur NaN ou Infinity.");
}
sum += v * v;
}
const magnitude = Math.sqrt(sum);
if (!Number.isFinite(magnitude) || magnitude <= 0) {
throw new Error("L'embedding facial est invalide.");
}
const embedding: FaceEmbedding = [];
for (let i = 0; i < values.length; i++) {
embedding.push(values[i] / magnitude);
}
return embedding;
}
function readEmbedding(output: any): FaceEmbedding {
const values = outputToFloat32(output);
if (values.length !== MODEL_OUTPUT_SIZE) {
throw new Error(
'La sortie TFLite ne correspond pas. Dimensions détectées : ' +
values.length +
'. Dimensions requises : ' +
MODEL_OUTPUT_SIZE +
'.',
);
}
const firstEmbedding = values.subarray(0, FACE_EMBEDDING_SIZE);
return normalizeEmbedding(firstEmbedding);
}
export async function generateFaceEmbedding(
imageUri: string,
face: DetectedFace,
) {
if (!imageUri || !imageUri.trim()) {
throw new Error("Aucune image de visage fournie.");
}
try {
const model = await loadFaceModel();
const input = await preprocessFace(imageUri, face);
if (input.length !== MODEL_INPUT_SIZE) {
throw new Error(
"Le tenseur d'entrée est invalide : " +
input.length +
'. Dimensions requises : ' +
MODEL_INPUT_SIZE +
'.',
);
}
const inputBuffer = toArrayBuffer(input);
const modelInputs = Array.from(
{ length: MODEL_INPUT_COUNT },
() => inputBuffer,
);
const outputs = await model.run(modelInputs);
if (!outputs || !outputs[0]) {
throw new Error("Le modèle face_recognizer.tflite n'a renvoyé aucun résultat.");
}
const embedding = readEmbedding(outputs[0]);
console.log('[FaceEmbedding] Embedding généré.', {
dimensions: embedding.length,
sample: embedding.slice(0, 5).map((v) => Number(v.toFixed(4))),
});
return embedding;
} catch (error) {
console.error('[FaceEmbedding] Erreur de génération :', error);
if (error instanceof Error) {
throw new Error(
'Échec de la génération de l’embedding facial : ' + error.message,
);
}
throw new Error(
"Une erreur est survenue lors de la génération de l'embedding facial.",
);
}
}
export async function selfTestSamePerson(
uri1: string,
face1: DetectedFace,
uri2: string,
face2: DetectedFace,
) {
const e1 = await generateFaceEmbedding(uri1, face1);
const e2 = await generateFaceEmbedding(uri2, face2);
const { similarity } = compareFaces(e1, e2);
console.log(
'[SELFTEST] Similarité entre deux images de la même personne :',
similarity,
);
return similarity;
}
export function resetFaceModel(): void {
loadedModel = null;
loadingPromise = null;
console.log('[FaceEmbedding] Modèle réinitialisé.');
}
export function isFaceModelLoaded(): boolean {
return loadedModel !== null;
}