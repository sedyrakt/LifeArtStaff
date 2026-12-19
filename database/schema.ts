/**
 * LIFE'S ART STAFF
 * DATABASE SCHEMA
 *
 * Compatible with legacy and current settings columns.
 * Supports:
 * - Manual attendance
 * - QR Code attendance
 * - Facial Recognition attendance
 */

export const DATABASE_NAME = 'lifeart_staff.db';

export const DATABASE_VERSION = 3;

export const DATABASE_SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff'
    CHECK(role IN ('admin', 'manager', 'staff')),
  photo_uri TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_code TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  position TEXT,
  department TEXT,
  photo_uri TEXT,
  qr_code TEXT UNIQUE,
  facial_template TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK(status IN ('active', 'inactive')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  attendance_date TEXT NOT NULL,
  check_in TEXT,
  check_out TEXT,

  method TEXT NOT NULL DEFAULT 'manual'
    CHECK(method IN (
      'manual',
      'qrcode',
      'facial'
    )),

  status TEXT NOT NULL DEFAULT 'present'
    CHECK(status IN (
      'present',
      'late',
      'absent',
      'leave',
      'holiday'
    )),

  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY(employee_id)
    REFERENCES employees(id)
    ON DELETE CASCADE,

  UNIQUE(employee_id, attendance_date)
);

/**
 * SETTINGS
 *
 * Compatible with legacy and current settings columns.
 */

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  key TEXT,
  value TEXT,

  setting_key TEXT,
  setting_value TEXT,

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_employees_code
ON employees(employee_code);

CREATE INDEX IF NOT EXISTS idx_employees_name
ON employees(last_name, first_name);

CREATE INDEX IF NOT EXISTS idx_attendance_date
ON attendance(attendance_date);

CREATE INDEX IF NOT EXISTS idx_attendance_employee
ON attendance(employee_id);

CREATE INDEX IF NOT EXISTS idx_users_email
ON users(email);
`;