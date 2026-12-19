
/**
 * LIFE'S ART STAFF
 * SERVICE DE POINTAGE PAR RECONNAISSANCE FACIALE
 *
 * Logique :
 *   1. Vérifier la vivacité du visage (clignement + tourner à gauche + tourner à droite)
 *   2. Récupérer les employés via l'adaptateur
 *   3. Rechercher l'employé correspondant à l'empreinte faciale en direct
 *   4. Si aucun pointage n'existe aujourd'hui → enregistrer l'entrée
 *   5. Si l'entrée existe mais pas encore la sortie → enregistrer la sortie
 *   6. Si la sortie est déjà enregistrée → erreur
 */

import {
  FaceEmbedding,
  compareFaces,
  parseFaceTemplate,
  FACE_MATCH_THRESHOLD,
} from './faceComparison';

import {
  isLivenessVerified,
  LivenessState,
} from './faceLiveness';

export type FacialEmployee = {
  id: number;
  employee_code?: string;
  first_name?: string;
  last_name?: string;
  facial_template?: string | number[] | null;
  is_active?: number | boolean;
  status?: string;
};

export type FacialAttendanceAdapter = {
  getEmployees: () => Promise<FacialEmployee[]>;

  getAttendanceForDate: (
    employeeId: number,
    date: string,
  ) => Promise<any>;

  createAttendance: (
    employeeId: number,
    date: string,
    method: 'facial',
  ) => Promise<any>;

  checkOut: (
    attendanceId: number,
  ) => Promise<any>;
};

export type FacialAttendanceResult = {
  success: boolean;
  action?: 'check-in' | 'check-out';
  employee?: FacialEmployee;
  similarity?: number;
  message: string;
};

/**
 * Obtenir la date actuelle au format YYYY-MM-DD
 * selon le fuseau horaire local.
 */
export function getAttendanceDate(
  date: Date = new Date(),
): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/**
 * Vérifier si un employé est actif.
 *
 * Un employé est considéré comme actif si :
 *   - is_active n'est ni false ni 0
 *   - status est différent de 'inactive'
 */
function isEmployeeActive(
  employee: FacialEmployee,
): boolean {
  if (
    employee.is_active === false ||
    employee.is_active === 0
  ) {
    return false;
  }

  if (
    typeof employee.status === 'string' &&
    employee.status.toLowerCase() === 'inactive'
  ) {
    return false;
  }

  return true;
}

/**
 * Rechercher l'employé correspondant à l'empreinte faciale en direct.
 *
 * Parcourir tous les employés actifs :
 *   - Analyser le modèle facial enregistré
 *   - Si aucun modèle n'existe → ignorer l'employé
 *   - Comparer avec l'empreinte faciale en direct
 *   - Si une correspondance est trouvée → conserver le meilleur résultat
 *
 * Retour :
 *   - Meilleure correspondance (employé + similarité)
 *   - null si aucune correspondance n'est trouvée
 */
export async function identifyEmployeeByFace(
  liveEmbedding: FaceEmbedding,
  employees: FacialEmployee[],
  threshold: number = FACE_MATCH_THRESHOLD,
): Promise<{
  employee: FacialEmployee;
  similarity: number;
} | null> {
  let bestMatch: {
    employee: FacialEmployee;
    similarity: number;
  } | null = null;

  for (const employee of employees) {
    if (!isEmployeeActive(employee)) {
      continue;
    }

    const savedEmbedding = parseFaceTemplate(
      employee.facial_template,
    );

    if (!savedEmbedding) {
      continue;
    }

    try {
      const comparison = compareFaces(
        liveEmbedding,
        savedEmbedding,
        threshold,
      );

      if (
        comparison.matched &&
        (!bestMatch ||
          comparison.similarity > bestMatch.similarity)
      ) {
        bestMatch = {
          employee,
          similarity: comparison.similarity,
        };
      }
    } catch (error) {
      // Empreinte faciale invalide ou mal enregistrée → ignorer cet employé.
      continue;
    }
  }

  return bestMatch;
}

/**
 * Enregistrer le pointage par reconnaissance faciale.
 *
 * Premier scan valide  → entrée
 * Deuxième scan valide → sortie
 *
 * La vérification de la vivacité du visage DOIT être effectuée
 * avant l'appel de cette fonction.
 */
export async function registerFacialAttendance(
  liveEmbedding: FaceEmbedding,
  liveness: LivenessState,
  adapter: FacialAttendanceAdapter,
): Promise<FacialAttendanceResult> {
  if (!isLivenessVerified(liveness)) {
    return {
      success: false,
      message: 'La vérification de la vivacité du visage a échoué.',
    };
  }

  try {
    // 1. Récupérer la liste des employés
    const employees = await adapter.getEmployees();

    if (!employees || employees.length === 0) {
      return {
        success: false,
        message: 'Aucun employé n’est enregistré.',
      };
    }

    // 2. Rechercher l'employé correspondant au visage
    const match = await identifyEmployeeByFace(
      liveEmbedding,
      employees,
    );

    if (!match) {
      return {
        success: false,
        message: 'Aucun employé ne correspond à ce visage.',
      };
    }

    const employee = match.employee;
    const today = getAttendanceDate();

    // 3. Vérifier si un pointage existe déjà aujourd'hui
    const existingAttendance =
      await adapter.getAttendanceForDate(
        employee.id,
        today,
      );

    // 4. Aucun pointage existant → enregistrer l'entrée
    if (!existingAttendance) {
      await adapter.createAttendance(
        employee.id,
        today,
        'facial',
      );

      return {
        success: true,
        action: 'check-in',
        employee,
        similarity: match.similarity,
        message: 'Votre entrée a été enregistrée avec succès.',
      };
    }

    // 5. Si la sortie est déjà enregistrée → refuser le nouveau pointage
    if (
      existingAttendance.check_out ||
      existingAttendance.checkOut
    ) {
      return {
        success: false,
        employee,
        similarity: match.similarity,
        message: 'Votre sortie a déjà été enregistrée aujourd’hui.',
      };
    }

    // 6. Une entrée existe, mais pas encore de sortie → enregistrer la sortie
    const attendanceId =
      existingAttendance.id ??
      existingAttendance.attendance_id;

    if (typeof attendanceId !== 'number') {
      throw new Error('Identifiant du pointage introuvable.');
    }

    await adapter.checkOut(attendanceId);

    return {
      success: true,
      action: 'check-out',
      employee,
      similarity: match.similarity,
      message: 'Votre sortie a été enregistrée avec succès.',
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : 'Une erreur est survenue lors du pointage par reconnaissance faciale.',
    };
  }
}
