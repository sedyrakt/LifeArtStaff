
/**
 * LIFE'S ART STAFF
 * QR CODE SERVICE
 *
 * Génération et validation des QR Codes employés.
 * Fonctionnement 100% offline.
 */

export const QR_CODE_PREFIX = 'LIFESART-STAFF:';

export type EmployeeQRCodeData = {
  employeeCode: string;
  qrCode: string;
};

/**
 * Nettoie le code employé.
 */
function normalizeEmployeeCode(employeeCode: string): string {
  if (typeof employeeCode !== 'string') {
    throw new Error('Code employé invalide.');
  }

  const normalized = employeeCode.trim().toUpperCase();

  if (!normalized) {
    throw new Error('Le code employé est obligatoire.');
  }

  return normalized;
}

/**
 * Génère le QR Code d'un employé.
 *
 * Exemple :
 * LIFESART-STAFF:EMP001
 */
export function generateEmployeeQRCode(
  employeeCode: string,
): string {
  const normalizedCode = normalizeEmployeeCode(employeeCode);

  return `${QR_CODE_PREFIX}${normalizedCode}`;
}

/**
 * Vérifie si une valeur est un QR Code Life's Art Staff.
 */
export function isValidEmployeeQRCode(
  qrCode: string,
): boolean {
  if (typeof qrCode !== 'string') {
    return false;
  }

  const value = qrCode.trim();

  if (!value.startsWith(QR_CODE_PREFIX)) {
    return false;
  }

  const employeeCode = value
    .slice(QR_CODE_PREFIX.length)
    .trim();

  return employeeCode.length > 0;
}

/**
 * Extrait le code employé depuis le QR Code.
 */
export function parseEmployeeQRCode(
  qrCode: string,
): string | null {
  if (typeof qrCode !== 'string') {
    return null;
  }

  const value = qrCode.trim();

  if (!isValidEmployeeQRCode(value)) {
    return null;
  }

  const employeeCode = value
    .slice(QR_CODE_PREFIX.length)
    .trim()
    .toUpperCase();

  return employeeCode || null;
}

/**
 * Retourne les données complètes du QR Code.
 */
export function getEmployeeQRCodeData(
  employeeCode: string,
): EmployeeQRCodeData {
  const normalizedCode = normalizeEmployeeCode(employeeCode);

  return {
    employeeCode: normalizedCode,
    qrCode: generateEmployeeQRCode(normalizedCode),
  };
}

/**
 * Compare un QR Code scanné avec le code d'un employé.
 */
export function matchesEmployeeQRCode(
  scannedQRCode: string,
  employeeCode: string,
): boolean {
  const scannedCode = parseEmployeeQRCode(scannedQRCode);

  if (!scannedCode) {
    return false;
  }

  try {
    return scannedCode === normalizeEmployeeCode(employeeCode);
  } catch {
    return false;
  }
}

/**
 * Nettoie et normalise un QR Code.
 */
export function normalizeEmployeeQRCode(
  qrCode: string,
): string | null {
  const employeeCode = parseEmployeeQRCode(qrCode);

  if (!employeeCode) {
    return null;
  }

  return generateEmployeeQRCode(employeeCode);
}
