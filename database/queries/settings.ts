
import * as SQLite from 'expo-sqlite';

// ======================================================
// DATABASE
// ======================================================

const DATABASE_NAME = 'lifeart_staff.db';

let database: ReturnType<typeof SQLite.openDatabaseAsync> | null =
  null;

async function getDatabase() {
  if (!database) {
    database = SQLite.openDatabaseAsync(DATABASE_NAME);
  }

  return await database;
}

// ======================================================
// TYPES
// ======================================================

export type AppSetting = {
  key: string;
  value: string;
  updated_at?: string;
};

// ======================================================
// INITIALIZE TABLE
// ======================================================

export async function initializeSettingsTable(): Promise<void> {
  const db = await getDatabase();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

// ======================================================
// GET ONE SETTING
// ======================================================

export async function getSetting(
  key: string,
): Promise<string | null> {
  try {
    const db = await getDatabase();

    await initializeSettingsTable();

    const result = await db.getFirstAsync<{
      value: string;
    }>(
      `SELECT value FROM settings WHERE key = ? LIMIT 1`,
      [key],
    );

    return result?.value ?? null;
  } catch (error) {
    console.error('GET SETTING ERROR:', error);
    return null;
  }
}

// ======================================================
// SAVE / UPDATE SETTING
// ======================================================

export async function setSetting(
  key: string,
  value: string,
): Promise<void> {
  const db = await getDatabase();

  await initializeSettingsTable();

  await db.runAsync(
    `
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key)
      DO UPDATE SET
        value = excluded.value,
        updated_at = CURRENT_TIMESTAMP
    `,
    [key, value],
  );
}

// ======================================================
// GET ALL SETTINGS
// ======================================================

export async function getAllSettings(): Promise<AppSetting[]> {
  const db = await getDatabase();

  await initializeSettingsTable();

  const results = await db.getAllAsync<AppSetting>(
    `
      SELECT key, value, updated_at
      FROM settings
      ORDER BY key ASC
    `,
  );

  return results;
}

// ======================================================
// DELETE ONE SETTING
// ======================================================

export async function deleteSetting(
  key: string,
): Promise<void> {
  const db = await getDatabase();

  await initializeSettingsTable();

  await db.runAsync(
    'DELETE FROM settings WHERE key = ?',
    [key],
  );
}

// ======================================================
// CLEAR ALL SETTINGS
// ======================================================

export async function clearAllSettings(): Promise<void> {
  const db = await getDatabase();

  await initializeSettingsTable();

  await db.runAsync('DELETE FROM settings');
}

// ======================================================
// CHECK SETTING EXISTS
// ======================================================

export async function hasSetting(
  key: string,
): Promise<boolean> {
  const value = await getSetting(key);

  return value !== null;
}
