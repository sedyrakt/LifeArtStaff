
/**
 * LIFE'S ART STAFF
 * DATABASE - FACE TEMPLATE
 *
 * Gestion des modèles faciaux dans SQLite.
 * Compatible avec MobileFaceNet (128 dimensions).
 * Fonctionnement 100% offline.
 *
 * File: database/facialTemplates.ts
 */

import { getDatabase } from './initialize';

const EMBEDDING_SIZE = 128;

export type FaceTemplateRecord = {
  employee_id: number;
  facial_template: string;
  created_at: string;
  updated_at: string;
};

export type FaceTemplateInput = {
  employee_id: number;
  embedding: number[];
};

/**
 * Initialisation de la colonne facial_template.
 * Préserve les données existantes.
 */
let initializationPromise: Promise<void> | null = null;

export async function initializeFaceTemplateDatabase(): Promise<void> {
  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    const db = await getDatabase();

    const columns = await db.getAllAsync<{ name: string }>(
      'PRAGMA table_info(employees)'
    );

    if (columns.length === 0) {
      throw new Error(
        'La table employees doit être créée avant faceTemplate.'
      );
    }

    const hasTemplateColumn = columns.some(
      column => column.name === 'facial_template'
    );

    if (!hasTemplateColumn) {
      await db.execAsync(`
        ALTER TABLE employees
        ADD COLUMN facial_template TEXT;
      `);
    }
  })();

  try {
    await initializationPromise;
  } catch (error) {
    initializationPromise = null;
    throw error;
  }
}

/**
 * Validation de l'embedding.
 */
export function validateFaceEmbedding(
  embedding: number[]
): boolean {
  return (
    Array.isArray(embedding) &&
    embedding.length === EMBEDDING_SIZE &&
    embedding.every(
      value =>
        typeof value === 'number' &&
        Number.isFinite(value)
    )
  );
}

/**
 * Normalisation L2.
 */
export function normalizeFaceEmbedding(
  embedding: number[]
): number[] {
  if (!validateFaceEmbedding(embedding)) {
    throw new Error('Embedding facial invalide.');
  }

  const magnitude = Math.sqrt(
    embedding.reduce(
      (sum, value) => sum + value * value,
      0
    )
  );

  if (!Number.isFinite(magnitude) || magnitude <= 1e-12) {
    throw new Error('Embedding facial nul ou invalide.');
  }

  return embedding.map(value => value / magnitude);
}

/**
 * Conversion embedding vers JSON.
 */
export function serializeFaceEmbedding(
  embedding: number[]
): string {
  return JSON.stringify(
    normalizeFaceEmbedding(embedding)
  );
}

/**
 * Conversion JSON vers embedding.
 */
export function parseFaceTemplate(
  template: string | number[] | null | undefined
): number[] | null {
  if (!template) {
    return null;
  }

  try {
    const parsed: unknown =
      typeof template === 'string'
        ? JSON.parse(template)
        : template;

    if (
      !Array.isArray(parsed) ||
      parsed.length !== EMBEDDING_SIZE ||
      !parsed.every(
        value =>
          typeof value === 'number' &&
          Number.isFinite(value)
      )
    ) {
      return null;
    }

    return normalizeFaceEmbedding(parsed);
  } catch {
    return null;
  }
}

/**
 * Enregistrer ou remplacer le modèle facial.
 */
export async function saveFaceTemplate(
  employeeId: number,
  embedding: number[]
): Promise<void> {
  if (!Number.isInteger(employeeId) || employeeId <= 0) {
    throw new Error('Identifiant employé invalide.');
  }

  const normalized = normalizeFaceEmbedding(embedding);
  const serialized = JSON.stringify(normalized);

  await initializeFaceTemplateDatabase();

  const db = await getDatabase();

  const result = await db.runAsync(
    `
      UPDATE employees
      SET facial_template = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    serialized,
    employeeId
  );

  if (result.changes === 0) {
    throw new Error('Employé introuvable.');
  }

  console.log('[FaceTemplate] Template saved:', {
    employeeId,
    dimensions: normalized.length,
    serializedLength: serialized.length,
  });
}

/**
 * Récupérer le modèle facial d'un employé.
 */
export async function getFaceTemplate(
  employeeId: number
): Promise<number[] | null> {
  await initializeFaceTemplateDatabase();

  const db = await getDatabase();

  const employee = await db.getFirstAsync<{
    facial_template: string | null;
  }>(
    `
      SELECT facial_template
      FROM employees
      WHERE id = ?
      LIMIT 1
    `,
    employeeId
  );

  if (!employee) {
    return null;
  }

  return parseFaceTemplate(employee.facial_template);
}

/**
 * Vérifier si un employé possède un modèle facial.
 */
export async function hasFaceTemplate(
  employeeId: number
): Promise<boolean> {
  return (await getFaceTemplate(employeeId)) !== null;
}

/**
 * Récupérer tous les modèles faciaux des employés actifs.
 *
 * IMPORTANT:
 * Le projet utilise status = 'active',
 * et non is_active = 1.
 */
export async function getAllFaceTemplates(): Promise<
  Array<{
    employee_id: number;
    embedding: number[];
  }>
> {
  await initializeFaceTemplateDatabase();

  const db = await getDatabase();

  const rows = await db.getAllAsync<{
    id: number;
    facial_template: string | null;
  }>(
    `
      SELECT id, facial_template
      FROM employees
      WHERE facial_template IS NOT NULL
        AND facial_template != ''
        AND status = 'active'
      ORDER BY id ASC
    `
  );

  const templates: Array<{
    employee_id: number;
    embedding: number[];
  }> = [];

  for (const row of rows) {
    const embedding = parseFaceTemplate(
      row.facial_template
    );

    if (!embedding) {
      console.warn(
        '[FaceTemplate] Invalid template skipped:',
        row.id
      );
      continue;
    }

    templates.push({
      employee_id: row.id,
      embedding,
    });
  }

  console.log('[FaceTemplate] Templates loaded:', {
    total: templates.length,
  });

  return templates;
}

/**
 * Supprimer le modèle facial d'un employé.
 */
export async function deleteFaceTemplate(
  employeeId: number
): Promise<void> {
  await initializeFaceTemplateDatabase();

  const db = await getDatabase();

  await db.runAsync(
    `
      UPDATE employees
      SET facial_template = NULL,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    employeeId
  );
}

/**
 * Supprimer tous les modèles faciaux.
 */
export async function deleteAllFaceTemplates(): Promise<void> {
  await initializeFaceTemplateDatabase();

  const db = await getDatabase();

  await db.runAsync(`
    UPDATE employees
    SET facial_template = NULL,
        updated_at = CURRENT_TIMESTAMP
  `);
}

/**
 * Compter les modèles faciaux valides.
 */
export async function countFaceTemplates(): Promise<number> {
  const templates = await getAllFaceTemplates();

  return templates.length;
}

/**
 * Vérifier si la base faciale est initialisée.
 */
export async function isFaceTemplateDatabaseReady(): Promise<boolean> {
  try {
    await initializeFaceTemplateDatabase();
    return true;
  } catch (error) {
    console.error(
      '[FaceTemplate] Database initialization error:',
      error
    );

    return false;
  }
}
