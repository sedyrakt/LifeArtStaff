
/**
 * LIFE'S ART STAFF
 * BASE DE DONNÉES DES UTILISATEURS
 */

import * as Crypto from 'expo-crypto';

import { getDatabase } from './initialize';

export type UserRole = 'admin' | 'manager' | 'staff';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  photo_uri: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role?: UserRole;
  photo_uri?: string | null;
}

const normalizeEmail = (email: string) =>
  email.trim().toLowerCase();

async function hashPassword(
  password: string,
  salt: string
): Promise<string> {
  let hash = `${salt}:${password}`;

  for (let i = 0; i < 10000; i++) {
    hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      hash
    );
  }

  return hash;
}

function createSalt(): string {
  return Array.from(Crypto.getRandomBytes(32))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function createUser(
  input: CreateUserInput
): Promise<number> {
  const db = await getDatabase();

  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (!name || !email || !input.password) {
    throw new Error(
      'Veuillez remplir correctement tous les champs.'
    );
  }

  if (input.password.length < 6) {
    throw new Error(
      'Le mot de passe doit contenir au moins 6 caractères.'
    );
  }

  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM users WHERE email = ?',
    email
  );

  if (existing) {
    throw new Error(
      'Cette adresse e-mail est déjà utilisée par un autre utilisateur.'
    );
  }

  const count = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM users'
  );

  const role: UserRole =
    count?.total === 0 ? 'admin' : input.role ?? 'staff';

  const salt = createSalt();
  const passwordHash = await hashPassword(input.password, salt);

  const result = await db.runAsync(
    `INSERT INTO users (
      name,
      email,
      password_hash,
      password_salt,
      role,
      photo_uri
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    name,
    email,
    passwordHash,
    salt,
    role,
    input.photo_uri ?? null
  );

  return result.lastInsertRowId;
}

export async function loginUser(
  email: string,
  password: string
): Promise<User> {
  const db = await getDatabase();

  const normalizedEmail = normalizeEmail(email);

  const row = await db.getFirstAsync<
    User & {
      password_hash: string;
      password_salt: string;
    }
  >(
    `SELECT * FROM users
     WHERE email = ?
     AND is_active = 1`,
    normalizedEmail
  );

  if (!row) {
    throw new Error(
      'Adresse e-mail ou mot de passe incorrect.'
    );
  }

  const hash = await hashPassword(password, row.password_salt);

  if (hash !== row.password_hash) {
    throw new Error(
      'Adresse e-mail ou mot de passe incorrect.'
    );
  }

  const {
    password_hash,
    password_salt,
    ...user
  } = row;

  return user;
}

export async function getAllUsers(): Promise<User[]> {
  const db = await getDatabase();

  return db.getAllAsync<User>(
    `SELECT id, name, email, role, photo_uri,
     is_active, created_at, updated_at
     FROM users
     ORDER BY created_at DESC`
  );
}

export async function getUserById(
  id: number
): Promise<User | null> {
  const db = await getDatabase();

  return db.getFirstAsync<User>(
    `SELECT id, name, email, role, photo_uri,
     is_active, created_at, updated_at
     FROM users WHERE id = ?`,
    id
  );
}

export async function updateUser(
  id: number,
  input: Partial<CreateUserInput>
): Promise<void> {
  const db = await getDatabase();

  const current = await db.getFirstAsync<User>(
    'SELECT * FROM users WHERE id = ?',
    id
  );

  if (!current) {
    throw new Error('Utilisateur introuvable.');
  }

  if (input.email) {
    const email = normalizeEmail(input.email);

    const duplicate = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM users WHERE email = ? AND id != ?',
      email,
      id
    );

    if (duplicate) {
      throw new Error(
        'Cette adresse e-mail est déjà utilisée.'
      );
    }

    await db.runAsync(
      `UPDATE users SET email = ? WHERE id = ?`,
      email,
      id
    );
  }

  if (input.name !== undefined) {
    await db.runAsync(
      'UPDATE users SET name = ? WHERE id = ?',
      input.name.trim(),
      id
    );
  }

  if (input.role !== undefined) {
    await db.runAsync(
      'UPDATE users SET role = ? WHERE id = ?',
      input.role,
      id
    );
  }

  if (input.photo_uri !== undefined) {
    await db.runAsync(
      'UPDATE users SET photo_uri = ? WHERE id = ?',
      input.photo_uri,
      id
    );
  }

  if (input.password) {
    if (input.password.length < 6) {
      throw new Error(
        'Le mot de passe doit contenir au moins 6 caractères.'
      );
    }

    const salt = createSalt();
    const passwordHash = await hashPassword(input.password, salt);

    await db.runAsync(
      `UPDATE users
       SET password_hash = ?,
           password_salt = ?
       WHERE id = ?`,
      passwordHash,
      salt,
      id
    );
  }

  await db.runAsync(
    `UPDATE users SET updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    id
  );
}

export async function setUserActive(
  id: number,
  active: boolean
): Promise<void> {
  const db = await getDatabase();

  await db.runAsync(
    `UPDATE users
     SET is_active = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    active ? 1 : 0,
    id
  );
}

export async function deleteUser(id: number): Promise<void> {
  const db = await getDatabase();

  await db.runAsync(
    'DELETE FROM users WHERE id = ?',
    id
  );
}

export async function hasUsers(): Promise<boolean> {
  const db = await getDatabase();

  const result = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM users'
  );

  return (result?.total ?? 0) > 0;
}
