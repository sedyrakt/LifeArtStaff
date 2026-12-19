/**
 * LIFE'S ART STAFF
 * FACE COMPARISON SERVICE
 *
 * File: services/faceComparison.ts
 */

export type FaceEmbedding = number[];

export type FaceComparisonResult = {
  similarity: number;
  matched: boolean;
};

export const FACE_EMBEDDING_SIZE = 128;

/**
 * Seuil cosine similarity.
 * MobileFaceNet: olona iray → 0.5-0.9, olona samy hafa → -0.2-0.3.
 * 0.60 = fifandanjan'ny sécurité sy fahombiazana.
 */
export const FACE_MATCH_THRESHOLD = 0.6;

/**
 * Hamarino fa embedding marina (128 nombre finis).
 */
export function validateEmbedding(
  embedding: unknown,
): embedding is FaceEmbedding {
  return (
    Array.isArray(embedding) &&
    embedding.length === FACE_EMBEDDING_SIZE &&
    embedding.every(v => typeof v === 'number' && Number.isFinite(v))
  );
}

/**
 * Parse facial_template avy amin'ny DB.
 * Manohana: JSON string, array, na null.
 */
export function parseFaceTemplate(template: unknown): FaceEmbedding | null {
  if (template === null || template === undefined) return null;

  let arr: unknown;

  if (typeof template === 'string') {
    const trimmed = template.trim();
    if (!trimmed) return null;

    try {
      arr = JSON.parse(trimmed);
    } catch {
      return null;
    }
  } else if (Array.isArray(template)) {
    arr = template;
  } else {
    return null;
  }

  return validateEmbedding(arr) ? arr : null;
}

/**
 * Serialize embedding ho JSON string.
 */
export function serializeFaceTemplate(embedding: FaceEmbedding): string {
  if (!Array.isArray(embedding) || embedding.length !== FACE_EMBEDDING_SIZE) {
    throw new Error(
      `Embedding tsy mety: ${embedding?.length ?? 'null'}. Ilaina ${FACE_EMBEDDING_SIZE}.`,
    );
  }

  for (const v of embedding) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error('Embedding misy NaN na Infinity.');
    }
  }

  return JSON.stringify(embedding);
}

/**
 * Cosine similarity (normalize dynamic, miasa na dia tsy unit-length aza).
 */
export function cosineSimilarity(a: FaceEmbedding, b: FaceEmbedding): number {
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length !== FACE_EMBEDDING_SIZE ||
    b.length !== FACE_EMBEDDING_SIZE
  ) {
    throw new Error(
      `Embedding dimensions mismatch: a=${a?.length}, b=${b?.length}.`,
    );
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < FACE_EMBEDDING_SIZE; i++) {
    const va = a[i];
    const vb = b[i];

    if (!Number.isFinite(va) || !Number.isFinite(vb)) {
      throw new Error('Embedding misy NaN na Infinity.');
    }

    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  if (normA <= 0 || normB <= 0) {
    throw new Error('Embedding zero magnitude.');
  }

  const similarity = dot / (Math.sqrt(normA) * Math.sqrt(normB));

  return Math.max(-1, Math.min(1, similarity));
}

/**
 * Mampitaha embeddings roa.
 */
export function compareFaces(
  a: FaceEmbedding,
  b: FaceEmbedding,
  threshold: number = FACE_MATCH_THRESHOLD,
): FaceComparisonResult {
  const similarity = cosineSimilarity(a, b);

  return {
    similarity,
    matched: similarity >= threshold,
  };
}