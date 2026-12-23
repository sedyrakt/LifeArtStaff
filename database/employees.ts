/**
 * LIFE'S ART STAFF
 * EMPLOYEES DATABASE
 */

import { getDatabase } from './initialize';

export type EmployeeStatus = 'active' | 'inactive';

export interface Employee {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  position: string | null;
  department: string | null;
  photo_uri: string | null;
  qr_code: string | null;
  facial_template: string | null;
  status: EmployeeStatus;
  created_at: string;
  updated_at: string;
}

export interface EmployeeInput {
  employee_code: string;
  first_name: string;
  last_name: string;
  phone?: string | null;
  email?: string | null;
  position?: string | null;
  department?: string | null;
  photo_uri?: string | null;
  qr_code?: string | null;
  facial_template?: string | null;
  status?: EmployeeStatus;
}

function normalizeOptionalText(value?: string | null): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function createEmployee(
  input: EmployeeInput
): Promise<number> {
  const db = await getDatabase();

  const employeeCode = input.employee_code?.trim() ?? '';
  const firstName = input.first_name?.trim() ?? '';
  const lastName = input.last_name?.trim() ?? '';

  if (!employeeCode) {
    throw new Error('Code employé obligatoire.');
  }

  if (!firstName || !lastName) {
    throw new Error('Nom et prénom obligatoires.');
  }

  const phone = normalizeOptionalText(input.phone);
  const email = input.email?.trim().toLowerCase() || null;
  const position = normalizeOptionalText(input.position);
  const department = normalizeOptionalText(input.department);
  const photoUri = normalizeOptionalText(input.photo_uri);
  const qrCode =
    normalizeOptionalText(input.qr_code) ?? `LIFESART-STAFF:${employeeCode}`;
  const facialTemplate = input.facial_template ?? null;
  const status: EmployeeStatus =
    input.status === 'inactive' ? 'inactive' : 'active';

  const result = await db.runAsync(
    `INSERT INTO employees (
      employee_code,
      first_name,
      last_name,
      phone,
      email,
      position,
      department,
      photo_uri,
      qr_code,
      facial_template,
      status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    employeeCode,
    firstName,
    lastName,
    phone,
    email,
    position,
    department,
    photoUri,
    qrCode,
    facialTemplate,
    status
  );

  return result.lastInsertRowId;
}

export async function getAllEmployees(): Promise<Employee[]> {
  const db = await getDatabase();

  return db.getAllAsync<Employee>(
    `SELECT * FROM employees
     ORDER BY last_name ASC, first_name ASC`
  );
}

/**
 * Active employees — IMPORTANT: returns facial_template column.
 * (SELECT * includes all columns including facial_template)
 */
export async function getActiveEmployees(): Promise<Employee[]> {
  const db = await getDatabase();

  return db.getAllAsync<Employee>(
    `SELECT
      id,
      employee_code,
      first_name,
      last_name,
      phone,
      email,
      position,
      department,
      photo_uri,
      qr_code,
      facial_template,
      status,
      created_at,
      updated_at
     FROM employees
     WHERE status = 'active'
     ORDER BY last_name ASC, first_name ASC`
  );
}

export async function getEmployeeById(
  id: number
): Promise<Employee | null> {
  const db = await getDatabase();

  return db.getFirstAsync<Employee>(
    'SELECT * FROM employees WHERE id = ?',
    id
  );
}

export async function getEmployeeByCode(
  code: string
): Promise<Employee | null> {
  const db = await getDatabase();

  const normalizedCode = code?.trim() ?? '';
  if (!normalizedCode) {
    return null;
  }

  return db.getFirstAsync<Employee>(
    'SELECT * FROM employees WHERE employee_code = ?',
    normalizedCode
  );
}

export async function getEmployeeByQR(
  qrCode: string
): Promise<Employee | null> {
  const db = await getDatabase();

  const normalizedQR = qrCode?.trim() ?? '';
  if (!normalizedQR) {
    return null;
  }

  return db.getFirstAsync<Employee>(
    `SELECT * FROM employees
     WHERE qr_code = ?
     AND status = 'active'`,
    normalizedQR
  );
}

export async function searchEmployees(
  query: string
): Promise<Employee[]> {
  const db = await getDatabase();

  const search = `%${query?.trim() ?? ''}%`;

  return db.getAllAsync<Employee>(
    `SELECT * FROM employees
     WHERE employee_code LIKE ?
        OR first_name LIKE ?
        OR last_name LIKE ?
        OR phone LIKE ?
        OR email LIKE ?
        OR department LIKE ?
     ORDER BY last_name ASC, first_name ASC`,
    search,
    search,
    search,
    search,
    search,
    search
  );
}

export async function updateEmployee(
  id: number,
  input: Partial<EmployeeInput>
): Promise<void> {
  const db = await getDatabase();

  const fields: string[] = [];
  const values: (string | null)[] = [];

  const allowedFields = [
    'employee_code',
    'first_name',
    'last_name',
    'phone',
    'email',
    'position',
    'department',
    'photo_uri',
    'qr_code',
    'facial_template',
    'status',
  ] as const;

  for (const field of allowedFields) {
    if (input[field] !== undefined) {
      let value: string | null = input[field] as string | null;

      if (
        typeof value === 'string' &&
        ['employee_code', 'first_name', 'last_name'].includes(field)
      ) {
        value = value.trim();
        if (!value) {
          throw new Error(`Le champ ${field} ne peut pas être vide.`);
        }
      } else if (field === 'email') {
        value =
          typeof value === 'string' && value.trim().length > 0
            ? value.trim().toLowerCase()
            : null;
      } else if (
        ['phone', 'position', 'department', 'photo_uri', 'qr_code'].includes(
          field
        )
      ) {
        value = normalizeOptionalText(value);
      }

      fields.push(`${field} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return;

  fields.push('updated_at = CURRENT_TIMESTAMP');

  await db.runAsync(
    `UPDATE employees SET ${fields.join(', ')} WHERE id = ?`,
    ...values,
    id
  );
}

export async function setEmployeeStatus(
  id: number,
  status: EmployeeStatus
): Promise<void> {
  const db = await getDatabase();

  await db.runAsync(
    `UPDATE employees
     SET status = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    status,
    id
  );
}

export async function deleteEmployee(id: number): Promise<void> {
  const db = await getDatabase();

  await db.runAsync(
    'DELETE FROM employees WHERE id = ?',
    id
  );
}

export async function saveFacialTemplate(
  id: number,
  template: string
): Promise<void> {
  const db = await getDatabase();

  await db.runAsync(
    `UPDATE employees
     SET facial_template = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    template,
    id
  );
}

export async function getEmployeesCount(): Promise<number> {
  const db = await getDatabase();

  const result = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM employees'
  );

  return result?.total ?? 0;
}