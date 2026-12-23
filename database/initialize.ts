/**
 * LIFE'S ART STAFF
 * DATABASE INITIALIZATION
 *
 * SQLite initialization + automatic settings & attendance migration.
 * Preserves existing application data.
 */

import * as SQLite from 'expo-sqlite';

import {
  DATABASE_NAME,
  DATABASE_SCHEMA,
} from './schema';

let database: SQLite.SQLiteDatabase | null = null;

let initializationPromise:
  Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Vérifier les colonnes existantes.
 */
async function getTableColumns(
  db: SQLite.SQLiteDatabase,
  tableName: string
): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info("${tableName}")`
  );

  return rows.map((row) => row.name);
}

/**
 * Migration attendance: ajoute check_in_method & check_out_method
 * si absents, puis backfill depuis `method` pour les lignes existantes.
 */
async function migrateAttendance(
  db: SQLite.SQLiteDatabase
): Promise<void> {
  const columns = await getTableColumns(db, 'attendance');

  if (columns.length === 0) {
    return;
  }

  let added = false;

  if (!columns.includes('check_in_method')) {
    await db.execAsync(
      `ALTER TABLE attendance ADD COLUMN check_in_method TEXT;`
    );
    added = true;
  }

  if (!columns.includes('check_out_method')) {
    await db.execAsync(
      `ALTER TABLE attendance ADD COLUMN check_out_method TEXT;`
    );
    added = true;
  }

  if (added) {
    await db.execAsync(`
      UPDATE attendance
      SET check_in_method = COALESCE(check_in_method, method)
      WHERE check_in IS NOT NULL
        AND check_in_method IS NULL;

      UPDATE attendance
      SET check_out_method = COALESCE(check_out_method, method)
      WHERE check_out IS NOT NULL
        AND check_out_method IS NULL;
    `);

    console.log(
      '[DATABASE] Attendance method columns migration completed'
    );
  }
}

/**
 * Migration settings.
 *
 * Compatible avec :
 * - Ancienne structure: id, key, value
 * - Structure intermédiaire: id, setting_key, setting_value
 * - Nouvelle structure: id, key, value, setting_key, setting_value
 */
async function migrateSettings(
  db: SQLite.SQLiteDatabase
): Promise<void> {
  const columns = await getTableColumns(db, 'settings');

  const requiredColumns = [
    'id',
    'key',
    'value',
    'setting_key',
    'setting_value',
    'updated_at',
  ];

  const migrationNeeded = requiredColumns.some(
    (column) => !columns.includes(column)
  );

  if (migrationNeeded) {
    console.log('[DATABASE] Settings migration started');

    const oldRows = await db.getAllAsync<
      Record<string, unknown>
    >('SELECT * FROM settings');

    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        DROP TABLE IF EXISTS settings_migration_new;

        CREATE TABLE settings_migration_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          key TEXT,
          value TEXT,
          setting_key TEXT,
          setting_value TEXT,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      for (const row of oldRows) {
        const oldKey =
          row.key ?? row.setting_key ?? null;

        const oldValue =
          row.value ?? row.setting_value ?? null;

        const id =
          typeof row.id === 'number' ? row.id : null;

        const updatedAt =
          typeof row.updated_at === 'string'
            ? row.updated_at
            : null;

        await db.runAsync(
          `
          INSERT INTO settings_migration_new (
            id,
            key,
            value,
            setting_key,
            setting_value,
            updated_at
          )
          VALUES (?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))
          `,
          id,
          oldKey,
          oldValue,
          oldKey,
          oldValue,
          updatedAt
        );
      }

      await db.execAsync(`
        DROP TABLE settings;

        ALTER TABLE settings_migration_new
        RENAME TO settings;
      `);
    });

    console.log(
      `[DATABASE] Settings migration completed: ${oldRows.length} records preserved`
    );
  }

  /**
   * Unique indexes.
   */
  await db.execAsync(`
    CREATE UNIQUE INDEX IF NOT EXISTS
    idx_settings_legacy_key
    ON settings(key);

    CREATE UNIQUE INDEX IF NOT EXISTS
    idx_settings_current_key
    ON settings(setting_key);
  `);

  /**
   * Synchronize legacy INSERT -> current columns.
   */
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS
    trg_settings_legacy_insert
    AFTER INSERT ON settings
    WHEN NEW.setting_key IS NULL
      AND NEW.key IS NOT NULL
    BEGIN
      UPDATE settings
      SET
        setting_key = NEW.key,
        setting_value = NEW.value
      WHERE id = NEW.id;
    END;
  `);

  /**
   * Synchronize current INSERT -> legacy columns.
   */
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS
    trg_settings_current_insert
    AFTER INSERT ON settings
    WHEN NEW.key IS NULL
      AND NEW.setting_key IS NOT NULL
    BEGIN
      UPDATE settings
      SET
        key = NEW.setting_key,
        value = NEW.setting_value
      WHERE id = NEW.id;
    END;
  `);

  /**
   * Synchronize legacy UPDATE -> current columns.
   */
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS
    trg_settings_legacy_update
    AFTER UPDATE OF key, value ON settings
    WHEN NEW.setting_key IS NOT NEW.key
      OR NEW.setting_value IS NOT NEW.value
    BEGIN
      UPDATE settings
      SET
        setting_key = NEW.key,
        setting_value = NEW.value,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = NEW.id;
    END;
  `);

  /**
   * Synchronize current UPDATE -> legacy columns.
   */
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS
    trg_settings_current_update
    AFTER UPDATE OF setting_key, setting_value ON settings
    WHEN NEW.key IS NOT NEW.setting_key
      OR NEW.value IS NOT NEW.setting_value
    BEGIN
      UPDATE settings
      SET
        key = NEW.setting_key,
        value = NEW.setting_value,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = NEW.id;
    END;
  `);

  console.log('[DATABASE] Settings compatibility ready');
}

/**
 * Initialize database.
 */
export async function initializeDatabase():
Promise<SQLite.SQLiteDatabase> {
  if (database) {
    return database;
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      const db = await SQLite.openDatabaseAsync(
        DATABASE_NAME
      );

      await db.execAsync(
        'PRAGMA foreign_keys = ON;'
      );

      /**
       * Create application tables.
       */
      await db.execAsync(DATABASE_SCHEMA);

      /**
       * Migrate attendance & settings before application services
       * start reading/writing data.
       */
      await migrateAttendance(db);
      await migrateSettings(db);

      database = db;

      console.log(
        '[DATABASE] Initialization completed successfully'
      );

      return db;
    } catch (error) {
      initializationPromise = null;
      database = null;

      console.error(
        '[DATABASE] Initialization error:',
        error
      );

      throw error;
    }
  })();

  return initializationPromise;
}

/**
 * Get database.
 */
export async function getDatabase():
Promise<SQLite.SQLiteDatabase> {
  return initializeDatabase();
}

/**
 * Close database.
 */
export async function closeDatabase():
Promise<void> {
  if (!database) return;

  await database.closeAsync();

  database = null;
  initializationPromise = null;
}

/**
 * Reset connection without deleting database.
 */
export async function resetDatabaseConnection():
Promise<void> {
  database = null;
  initializationPromise = null;
}