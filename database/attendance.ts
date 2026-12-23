/**
 * LIFE'S ART STAFF
 * ATTENDANCE DATABASE MODULE (SQLite Offline)
 * File: database/attendance.ts
 *
 * - Check-in / Check-out automatique
 * - Cooldown désactivé par défaut (cooldownMinutes = 0) pour éviter l'erreur de sortie immédiate
 * - Traçabilité séparée check_in_method & check_out_method
 * - Gestion des statuts: present, late, absent, leave, holiday
 * - Requêtes dashboard: getAttendanceByDate, getAttendanceStats, getAttendanceHistory
 * - Suppression sécurisée
 * - Validation stricte du retour RegisterAttendanceResult (anti "cannot read property 'action' of undefined")
 */

import { getDatabase } from './index';

export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'absent'
  | 'leave'
  | 'holiday';

export type AttendanceMethod = 'qrcode' | 'facial' | 'manual';

export interface AttendanceRecord {
  id: number;
  employee_id: number;
  attendance_date: string; // YYYY-MM-DD
  check_in: string | null; // HH:MM
  check_out: string | null; // HH:MM
  check_in_method?: AttendanceMethod | null;
  check_out_method?: AttendanceMethod | null;
  status: AttendanceStatus;
  method: AttendanceMethod | null;
  notes: string | null;
  created_at: string;
}

export interface AttendanceWithEmployee extends AttendanceRecord {
  first_name?: string;
  last_name?: string;
  employee_code?: string;
  department?: string;
  position?: string;
  photo_uri?: string | null;
}

export interface AttendanceStats {
  total: number;
  present: number;
  late: number;
  absent: number;
  leave: number;
  holiday: number;
  checkedIn: number;
  checkedOut: number;
}

export interface RegisterAttendanceOptions {
  /**
   * 0 = pas de blocage après check-in (par défaut pour éviter l'erreur de sortie immédiate).
   */
  cooldownMinutes?: number;
  /**
   * Autorise par ex. entrée par QR Code et sortie par Facial (ou inversement).
   */
  allowMixedMethods?: boolean;
  /**
   * Heure limite d'arrivée pour marquer 'late' (ex: '08:30'). Null pour désactiver.
   */
  lateAfter?: string | null;
}

export interface RegisterAttendanceResult {
  action: 'check_in' | 'check_out';
  attendance: AttendanceRecord;
}

type SqlExecutor = {
  getFirstAsync: <T>(source: string, params?: any[]) => Promise<T | null>;
  getAllAsync: <T>(source: string, params?: any[]) => Promise<T[]>;
  runAsync: (
    source: string,
    params?: any[]
  ) => Promise<{ lastInsertRowId?: number; changes?: number }>;
  execAsync?: (source: string) => Promise<void>;
};

/* =====================================================
   DATE & TIME HELPERS
===================================================== */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayIsoDate(date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getCurrentTimeHHMM(date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function parseHHMMToMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function computeCheckInStatus(
  checkInTime: string,
  lateAfter?: string | null
): AttendanceStatus {
  if (!lateAfter) return 'present';
  const checkInMin = parseHHMMToMinutes(checkInTime);
  const limitMin = parseHHMMToMinutes(lateAfter);
  if (checkInMin === null || limitMin === null) return 'present';
  return checkInMin > limitMin ? 'late' : 'present';
}

function validateRegisterResult(
  result: RegisterAttendanceResult | null | undefined
): RegisterAttendanceResult {
  if (
    !result ||
    (result.action !== 'check_in' && result.action !== 'check_out') ||
    !result.attendance
  ) {
    throw new Error(
      "Réponse invalide lors de l'enregistrement du pointage."
    );
  }
  return result;
}

/* =====================================================
   SCHEMA / MIGRATION HELPERS
===================================================== */

let columnsEnsured = false;

async function ensureAttendanceColumns(): Promise<void> {
  if (columnsEnsured) return;
  const db = await getDatabase();

  const tableInfo = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(attendance);`
  );
  const existing = new Set(tableInfo.map((col) => col.name));

  if (!existing.has('check_in_method')) {
    await db.execAsync(
      `ALTER TABLE attendance ADD COLUMN check_in_method TEXT;`
    );
  }
  if (!existing.has('check_out_method')) {
    await db.execAsync(
      `ALTER TABLE attendance ADD COLUMN check_out_method TEXT;`
    );
  }

  columnsEnsured = true;
}

/* =====================================================
   CORE ATTENDANCE LOGIC (TX OR DB)
===================================================== */

async function executeRegisterAttendance(
  executor: SqlExecutor,
  employeeId: number,
  method: AttendanceMethod,
  attendanceDate: string,
  currentTime: string,
  notes: string | undefined,
  cooldownMinutes: number,
  allowMixedMethods: boolean,
  lateAfter?: string | null
): Promise<RegisterAttendanceResult> {
  const existing = await executor.getFirstAsync<AttendanceRecord>(
    `SELECT *
     FROM attendance
     WHERE employee_id = ? AND attendance_date = ?
     ORDER BY id DESC
     LIMIT 1;`,
    [employeeId, attendanceDate]
  );

  // 1. Aucun enregistrement aujourd'hui -> CHECK-IN
  if (!existing) {
    const status = computeCheckInStatus(currentTime, lateAfter);
    const mergedNotes = notes ?? null;

    const insertResult = await executor.runAsync(
      `INSERT INTO attendance (
        employee_id,
        attendance_date,
        check_in,
        check_out,
        check_in_method,
        check_out_method,
        status,
        method,
        notes
      ) VALUES (?, ?, ?, NULL, ?, NULL, ?, ?, ?);`,
      [
        employeeId,
        attendanceDate,
        currentTime,
        method,
        status,
        method,
        mergedNotes,
      ]
    );

    const insertedId = insertResult?.lastInsertRowId;
    const created =
      typeof insertedId === 'number' && insertedId > 0
        ? await executor.getFirstAsync<AttendanceRecord>(
            `SELECT * FROM attendance WHERE id = ?;`,
            [insertedId]
          )
        : await executor.getFirstAsync<AttendanceRecord>(
            `SELECT * FROM attendance
             WHERE employee_id = ? AND attendance_date = ?
             ORDER BY id DESC
             LIMIT 1;`,
            [employeeId, attendanceDate]
          );

    if (!created) {
      throw new Error("Impossible de récupérer l'entrée enregistrée.");
    }

    return {
      action: 'check_in',
      attendance: created,
    };
  }

  // 2. Statut spécial (congé / jour férié / absence) -> bloquer si pas de check_in
  if (
    !existing.check_in &&
    (existing.status === 'leave' ||
      existing.status === 'holiday' ||
      existing.status === 'absent')
  ) {
    throw new Error(
      `Impossible de pointer : la journée est marquée en "${existing.status}".`
    );
  }

  // 3. Entrée existante sans sortie -> CHECK-OUT
  if (existing.check_in && !existing.check_out) {
    const entryMethod = existing.check_in_method ?? existing.method;

    if (!allowMixedMethods && entryMethod && entryMethod !== method) {
      throw new Error(
        `L'entrée a été enregistrée par "${entryMethod}". Utilisez la même méthode pour la sortie.`
      );
    }

    if (cooldownMinutes > 0) {
      const checkInMin = parseHHMMToMinutes(existing.check_in);
      const nowMin = parseHHMMToMinutes(currentTime);

      if (checkInMin !== null && nowMin !== null) {
        const elapsedMin = nowMin - checkInMin;
        if (elapsedMin >= 0 && elapsedMin < cooldownMinutes) {
          const remainingMin = Math.max(1, cooldownMinutes - elapsedMin);
          throw new Error(
            `Entrée déjà enregistrée récemment. Veuillez patienter ${remainingMin} min avant la sortie.`
          );
        }
      }
    }

    const mergedNotes = notes
      ? [existing.notes, notes].filter(Boolean).join(' | ')
      : existing.notes;

    await executor.runAsync(
      `UPDATE attendance
       SET check_out = ?,
           check_out_method = ?,
           method = COALESCE(check_in_method, method, ?),
           notes = ?
       WHERE id = ?;`,
      [currentTime, method, method, mergedNotes, existing.id]
    );

    const updated = await executor.getFirstAsync<AttendanceRecord>(
      `SELECT * FROM attendance WHERE id = ?;`,
      [existing.id]
    );

    if (!updated) {
      throw new Error("Impossible de récupérer la sortie enregistrée.");
    }

    return {
      action: 'check_out',
      attendance: updated,
    };
  }

  // 4. Entrée ET sortie déjà enregistrées pour aujourd'hui
  throw new Error(
    "L'entrée et la sortie ont déjà été enregistrées pour aujourd'hui."
  );
}

/* =====================================================
   REGISTER ATTENDANCE (CHECK-IN / CHECK-OUT)
===================================================== */

export async function registerAttendance(
  employeeId: number,
  method: AttendanceMethod,
  notes?: string,
  options: RegisterAttendanceOptions = {}
): Promise<RegisterAttendanceResult> {
  await ensureAttendanceColumns();
  const db: any = await getDatabase();

  const now = new Date();
  const attendanceDate = getTodayIsoDate(now);
  const currentTime = getCurrentTimeHHMM(now);

  // Désactivé par défaut (0) pour permettre le check-out immédiat sans erreur
  const cooldownMinutes = Math.max(0, options.cooldownMinutes ?? 0);
  const allowMixedMethods = options.allowMixedMethods ?? true;

  let outcome: RegisterAttendanceResult | null = null;

  if (typeof db.withExclusiveTransactionAsync === 'function') {
    await db.withExclusiveTransactionAsync(async (tx: SqlExecutor) => {
      outcome = await executeRegisterAttendance(
        tx,
        employeeId,
        method,
        attendanceDate,
        currentTime,
        notes,
        cooldownMinutes,
        allowMixedMethods,
        options.lateAfter
      );
    });
  }

  if (!outcome) {
    outcome = await executeRegisterAttendance(
      db as SqlExecutor,
      employeeId,
      method,
      attendanceDate,
      currentTime,
      notes,
      cooldownMinutes,
      allowMixedMethods,
      options.lateAfter
    );
  }

  return validateRegisterResult(outcome);
}

/* =====================================================
   MANUAL / SPECIAL STATUS RECORDING
===================================================== */

export async function upsertSpecialAttendance(params: {
  employeeId: number;
  attendanceDate: string;
  status: AttendanceStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  method?: AttendanceMethod;
  notes?: string | null;
}): Promise<AttendanceRecord> {
  await ensureAttendanceColumns();
  const db = await getDatabase();

  const method = params.method ?? 'manual';
  const checkIn = params.checkIn ?? null;
  const checkOut = params.checkOut ?? null;

  const existing = await db.getFirstAsync<AttendanceRecord>(
    `SELECT * FROM attendance WHERE employee_id = ? AND attendance_date = ? LIMIT 1;`,
    [params.employeeId, params.attendanceDate]
  );

  if (existing) {
    await db.runAsync(
      `UPDATE attendance
       SET status = ?,
           check_in = ?,
           check_out = ?,
           check_in_method = ?,
           check_out_method = ?,
           method = ?,
           notes = ?
       WHERE id = ?;`,
      [
        params.status,
        checkIn,
        checkOut,
        checkIn ? method : null,
        checkOut ? method : null,
        method,
        params.notes ?? null,
        existing.id,
      ]
    );

    const updated = await db.getFirstAsync<AttendanceRecord>(
      `SELECT * FROM attendance WHERE id = ?;`,
      [existing.id]
    );
    if (!updated) throw new Error('Mise à jour impossible.');
    return updated;
  }

  const insertResult = await db.runAsync(
    `INSERT INTO attendance (
      employee_id,
      attendance_date,
      check_in,
      check_out,
      check_in_method,
      check_out_method,
      status,
      method,
      notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      params.employeeId,
      params.attendanceDate,
      checkIn,
      checkOut,
      checkIn ? method : null,
      checkOut ? method : null,
      params.status,
      method,
      params.notes ?? null,
    ]
  );

  const created = await db.getFirstAsync<AttendanceRecord>(
    `SELECT * FROM attendance WHERE id = ?;`,
    [insertResult.lastInsertRowId]
  );
  if (!created) throw new Error('Insertion impossible.');
  return created;
}

/* =====================================================
   QUERIES
===================================================== */

export async function getAttendanceHistory(): Promise<AttendanceWithEmployee[]> {
  await ensureAttendanceColumns();
  const db = await getDatabase();

  return db.getAllAsync<AttendanceWithEmployee>(
    `SELECT
      a.*,
      e.first_name,
      e.last_name,
      e.employee_code,
      e.department,
      e.position,
      e.photo_uri
     FROM attendance a
     LEFT JOIN employees e ON e.id = a.employee_id
     ORDER BY a.attendance_date DESC, a.id DESC;`
  );
}

export async function getAttendanceByDate(
  attendanceDate = getTodayIsoDate()
): Promise<AttendanceWithEmployee[]> {
  await ensureAttendanceColumns();
  const db = await getDatabase();

  return db.getAllAsync<AttendanceWithEmployee>(
    `SELECT
      a.*,
      e.first_name,
      e.last_name,
      e.employee_code,
      e.department,
      e.position,
      e.photo_uri
     FROM attendance a
     LEFT JOIN employees e ON e.id = a.employee_id
     WHERE a.attendance_date = ?
     ORDER BY a.id DESC;`,
    [attendanceDate]
  );
}

export async function getAttendanceStats(
  attendanceDate = getTodayIsoDate()
): Promise<AttendanceStats> {
  const rows = await getAttendanceByDate(attendanceDate);

  const stats: AttendanceStats = {
    total: rows.length,
    present: 0,
    late: 0,
    absent: 0,
    leave: 0,
    holiday: 0,
    checkedIn: 0,
    checkedOut: 0,
  };

  for (const row of rows) {
    if (row.status === 'present') stats.present++;
    else if (row.status === 'late') stats.late++;
    else if (row.status === 'absent') stats.absent++;
    else if (row.status === 'leave') stats.leave++;
    else if (row.status === 'holiday') stats.holiday++;

    if (row.check_in) stats.checkedIn++;
    if (row.check_out) stats.checkedOut++;
  }

  return stats;
}

export async function getTodayAttendanceForEmployee(
  employeeId: number,
  attendanceDate = getTodayIsoDate()
): Promise<AttendanceRecord | null> {
  await ensureAttendanceColumns();
  const db = await getDatabase();

  return db.getFirstAsync<AttendanceRecord>(
    `SELECT *
     FROM attendance
     WHERE employee_id = ? AND attendance_date = ?
     ORDER BY id DESC
     LIMIT 1;`,
    [employeeId, attendanceDate]
  );
}

export async function deleteAttendance(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM attendance WHERE id = ?;`, [id]);
}