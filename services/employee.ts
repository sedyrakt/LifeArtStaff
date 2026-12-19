
/**
 * LIFE'S ART STAFF
 * EMPLOYEE SERVICE
 *
 * Gestion complète des employés via SQLite.
 * Fonctionnement 100% offline.
 */

import {
  getDatabase,
} from '../database/initialize';

import type {
  Employee,
  EmployeeInput,
  EmployeeStatus,
} from '../database/employees';

export type {
  Employee,
  EmployeeInput,
  EmployeeStatus,
};

/* =========================================================
   GET ALL EMPLOYEES
========================================================= */

export async function getAllEmployees(): Promise<Employee[]> {
  const db = await getDatabase();

  return db.getAllAsync<Employee>(
    `SELECT *
     FROM employees
     ORDER BY last_name ASC, first_name ASC`
  );
}

/* =========================================================
   GET ACTIVE EMPLOYEES
========================================================= */

export async function getActiveEmployees(): Promise<Employee[]> {
  const db = await getDatabase();

  return db.getAllAsync<Employee>(
    `SELECT *
     FROM employees
     WHERE status = 'active'
     ORDER BY last_name ASC, first_name ASC`
  );
}

/* =========================================================
   GET EMPLOYEE BY ID
========================================================= */

export async function getEmployeeById(
  id: number,
): Promise<Employee | null> {
  const db = await getDatabase();

  return db.getFirstAsync<Employee>(
    'SELECT * FROM employees WHERE id = ?',
    id,
  );
}

/* =========================================================
   GET EMPLOYEE BY CODE
========================================================= */

export async function getEmployeeByCode(
  code: string,
): Promise<Employee | null> {
  const db = await getDatabase();

  return db.getFirstAsync<Employee>(
    'SELECT * FROM employees WHERE employee_code = ?',
    code.trim(),
  );
}

/* =========================================================
   UPDATE EMPLOYEE
========================================================= */

export async function updateEmployee(
  id: number,
  input: Partial<EmployeeInput>,
): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Identifiant employé invalide.');
  }

  const db = await getDatabase();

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

  const fields: string[] = [];
  const values: (string | null)[] = [];

  for (const field of allowedFields) {
    const rawValue = input[field];

    if (rawValue === undefined) continue;

    let value: string | null = rawValue as string | null;

    if (
      value !== null &&
      typeof value === 'string'
    ) {
      value = value.trim();
    }

    if (
      field === 'employee_code' ||
      field === 'first_name' ||
      field === 'last_name'
    ) {
      if (!value) {
        throw new Error(
          'Le code employé, le nom et le prénom sont obligatoires.',
        );
      }
    }

    if (field === 'email' && value) {
      value = value.toLowerCase();
    }

    fields.push(`${field} = ?`);
    values.push(value);
  }

  if (fields.length === 0) return;

  fields.push('updated_at = CURRENT_TIMESTAMP');

  const result = await db.runAsync(
    `UPDATE employees
     SET ${fields.join(', ')}
     WHERE id = ?`,
    ...values,
    id,
  );

  if (result.changes === 0) {
    throw new Error('Employé introuvable.');
  }
}

/* =========================================================
   SET EMPLOYEE STATUS
========================================================= */

export async function setEmployeeStatus(
  id: number,
  status: EmployeeStatus,
): Promise<void> {
  if (status !== 'active' && status !== 'inactive') {
    throw new Error('Statut employé invalide.');
  }

  const db = await getDatabase();

  const result = await db.runAsync(
    `UPDATE employees
     SET status = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    status,
    id,
  );

  if (result.changes === 0) {
    throw new Error('Employé introuvable.');
  }
}

/* =========================================================
   ACTIVATE EMPLOYEE
========================================================= */

export async function activateEmployee(
  id: number,
): Promise<void> {
  await setEmployeeStatus(id, 'active');
}

/* =========================================================
   DEACTIVATE EMPLOYEE
========================================================= */

export async function deactivateEmployee(
  id: number,
): Promise<void> {
  await setEmployeeStatus(id, 'inactive');
}

/* =========================================================
   DELETE EMPLOYEE
========================================================= */

export async function deleteEmployee(
  id: number,
): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Identifiant employé invalide.');
  }

  const db = await getDatabase();

  const result = await db.runAsync(
    'DELETE FROM employees WHERE id = ?',
    id,
  );

  if (result.changes === 0) {
    throw new Error('Employé introuvable.');
  }
}

/* =========================================================
   SAVE FACIAL TEMPLATE
========================================================= */

export async function saveFacialTemplate(
  id: number,
  template: string,
): Promise<void> {
  if (!template.trim()) {
    throw new Error('Modèle facial invalide.');
  }

  const db = await getDatabase();

  const result = await db.runAsync(
    `UPDATE employees
     SET facial_template = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    template,
    id,
  );

  if (result.changes === 0) {
    throw new Error('Employé introuvable.');
  }
}

/* =========================================================
   EMPLOYEES COUNT
========================================================= */

export async function getEmployeesCount(): Promise<number> {
  const db = await getDatabase();

  const result = await db.getFirstAsync<{
    total: number;
  }>(
    'SELECT COUNT(*) AS total FROM employees',
  );

  return result?.total ?? 0;
}

/* =========================================================
   SEARCH EMPLOYEES
========================================================= */

export async function searchEmployees(
  query: string,
): Promise<Employee[]> {
  const db = await getDatabase();

  const search = `%${query.trim()}%`;

  return db.getAllAsync<Employee>(
    `SELECT *
     FROM employees
     WHERE employee_code LIKE ?
        OR first_name LIKE ?
        OR last_name LIKE ?
        OR phone LIKE ?
        OR email LIKE ?
        OR department LIKE ?
     ORDER BY last_name ASC`,
    search,
    search,
    search,
    search,
    search,
    search,
  );
}
