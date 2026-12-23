/**
 * LIFE'S ART STAFF
 * DATABASE PUBLIC API
 * File: database/index.ts
 */

// Database connection
export {
  initializeDatabase,
  getDatabase,
  closeDatabase,
  resetDatabaseConnection,
} from './initialize';

// Schema
export {
  DATABASE_NAME,
  DATABASE_VERSION,
  DATABASE_SCHEMA,
} from './schema';

// Users
export {
  createUser,
  loginUser,
  getAllUsers,
  getUserById,
  updateUser,
  setUserActive,
  deleteUser,
  hasUsers,
} from './users';

export type {
  User,
  UserRole,
  CreateUserInput,
} from './users';

// Employees
export {
  createEmployee,
  getAllEmployees,
  getActiveEmployees,
  getEmployeeById,
  getEmployeeByCode,
  getEmployeeByQR,
  searchEmployees,
  updateEmployee,
  setEmployeeStatus,
  deleteEmployee,
  saveFacialTemplate,
  getEmployeesCount,
} from './employees';

export type {
  Employee,
  EmployeeInput,
  EmployeeStatus,
} from './employees';

// Attendance
export {
  getTodayIsoDate,
  getCurrentTimeHHMM,
  registerAttendance,
  upsertSpecialAttendance,
  getAttendanceHistory,
  getAttendanceByDate,
  getAttendanceStats,
  getTodayAttendanceForEmployee,
  deleteAttendance,
} from './attendance';

export type {
  AttendanceRecord,
  AttendanceRecord as Attendance,
  AttendanceMethod,
  AttendanceStatus,
  AttendanceStats,
  AttendanceWithEmployee,
  RegisterAttendanceOptions,
  RegisterAttendanceResult,
} from './attendance';

// Settings
export {
  setSetting,
  getSetting,
  getAllSettings,
  deleteSetting,
  clearSettings,
  setJSONSetting,
  getJSONSetting,
} from './settings';