
/**
 * LIFE'S ART STAFF
 * SETTINGS DATABASE SERVICE
 *
 * Uses setting_key / setting_value.
 * Backward compatible with key / value.
 */

import { getDatabase } from './initialize';

/**
 * Save setting.
 */
export async function setSetting(
  key: string,
  value: string
): Promise<void> {

  const db = await getDatabase();

  await db.runAsync(
    `
    INSERT INTO settings (
      setting_key,
      setting_value,
      updated_at
    )
    VALUES (?, ?, CURRENT_TIMESTAMP)

    ON CONFLICT(setting_key)
    DO UPDATE SET
      setting_value = excluded.setting_value,
      updated_at = CURRENT_TIMESTAMP
    `,
    key,
    value
  );
}

/**
 * Get one setting.
 */
export async function getSetting(
  key: string
): Promise<string | null> {

  const db = await getDatabase();

  const result = await db.getFirstAsync<{
    setting_value: string | null;
  }>(
    `
    SELECT setting_value
    FROM settings
    WHERE setting_key = ?
    LIMIT 1
    `,
    key
  );

  return result?.setting_value ?? null;
}

/**
 * Get all settings.
 */
export async function getAllSettings():
Promise<Record<string, string | null>> {

  const db = await getDatabase();

  const rows = await db.getAllAsync<{
    setting_key: string | null;
    setting_value: string | null;
  }>(
    `
    SELECT setting_key, setting_value
    FROM settings
    WHERE setting_key IS NOT NULL
    `
  );

  const settings: Record<string, string | null> = {};

  for (const row of rows) {
    if (row.setting_key !== null) {
      settings[row.setting_key] = row.setting_value;
    }
  }

  return settings;
}

/**
 * Delete one setting.
 */
export async function deleteSetting(
  key: string
): Promise<void> {

  const db = await getDatabase();

  await db.runAsync(
    `
    DELETE FROM settings
    WHERE setting_key = ?
    `,
    key
  );
}

/**
 * Delete all settings.
 */
export async function clearSettings(): Promise<void> {

  const db = await getDatabase();

  await db.runAsync(
    'DELETE FROM settings'
  );
}

/**
 * Save JSON setting.
 */
export async function setJSONSetting<T>(
  key: string,
  value: T
): Promise<void> {

  await setSetting(
    key,
    JSON.stringify(value)
  );
}

/**
 * Read JSON setting.
 */
export async function getJSONSetting<T>(
  key: string
): Promise<T | null> {

  const value = await getSetting(key);

  if (value === null) {
    return null;
  }

  try {
    return JSON.parse(value) as T;

  } catch (error) {
    console.error(
      '[SETTINGS] Invalid JSON:',
      key,
      error
    );

    return null;
  }
}
