/**
 * LIFE'S ART STAFF
 * SETTINGS SCREEN
 * File: app/(tabs)/settings.tsx
 *
 * Features:
 * - Dynamic Theme
 * - Database Backup (.db)
 * - Database Restore (.db)
 * - Expo SDK 58 FileSystem API
 * - Expo SQLite serialize / deserialize / backup
 * - SecureStore Logout
 */

import React, {
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import * as Sharing from 'expo-sharing';

import {
  File,
  Paths,
} from 'expo-file-system';

import { useTheme } from '../../contexts/ThemeContext';

import {
  closeDatabase,
  getDatabase,
  initializeDatabase,
  resetDatabaseConnection,
} from '../../database/initialize';

import {
  DATABASE_NAME,
} from '../../database/schema';

// =====================================================
// CONSTANTS
// =====================================================

const SESSION_KEY = 'lifeart_staff_session';

const APP_VERSION = '1.0.0';

const DARK_BACKGROUND = '#000000';

const RESTORE_TEMP_DATABASE =
  'lifeart_staff_restore_temp.db';

// =====================================================
// TYPES
// =====================================================

type ModalConfig = {
  title: string;
  message: string;
  icon: keyof typeof Ionicons.glyphMap;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm?: () => void | Promise<void>;
};

type BackupOperation =
  | 'backup'
  | 'restore'
  | null;

// =====================================================
// COMPONENT
// =====================================================

export default function SettingsScreen() {
  const { isDark, setIsDark, colors } = useTheme();

  const [loggingOut, setLoggingOut] = useState(false);

  const [backupOperation, setBackupOperation] =
    useState<BackupOperation>(null);

  const [modalVisible, setModalVisible] = useState(false);

  const [modalConfig, setModalConfig] = useState<ModalConfig>({
    title: '',
    message: '',
    icon: 'information-circle-outline',
  });

  const restoreDataRef = useRef<Uint8Array | null>(null);

  // =====================================================
  // DYNAMIC COLORS
  // =====================================================

  const pageColors = {
    background: isDark
      ? DARK_BACKGROUND
      : colors.background,

    card: colors.card,
    surface: colors.surface,
    text: colors.text,
    secondary: colors.secondary,
    border: colors.border,
    primary: colors.primary,
    primaryDark: colors.primaryDark,
    danger: colors.danger,
    success: colors.success,
    muted: colors.tabInactive,
  };

  // =====================================================
  // CUSTOM MODAL
  // =====================================================

  const showModal = (config: ModalConfig) => {
    setModalConfig(config);
    setModalVisible(true);
  };

  const closeModal = () => {
    if (loggingOut || backupOperation !== null) {
      return;
    }

    setModalVisible(false);
  };

  // =====================================================
  // DARK MODE
  // =====================================================

  const handleDarkToggle = async (value: boolean) => {
    try {
      await setIsDark(value);

    } catch (error) {
      console.error('[THEME TOGGLE]', error);

      showModal({
        title: 'Erreur',
        message:
          'Impossible de modifier le thème de l’application.',
        icon: 'alert-circle-outline',
        confirmText: 'Compris',
      });
    }
  };

  // =====================================================
  // DATABASE BACKUP
  // =====================================================

  const performBackup = async () => {
    if (backupOperation !== null) return;

    setBackupOperation('backup');

    try {
      console.log('[BACKUP] Starting SQLite backup...');

      const db = await getDatabase();

      const databaseBytes = await db.serializeAsync();

      if (
        !databaseBytes ||
        databaseBytes.length === 0
      ) {
        throw new Error(
          'La base de données est vide ou impossible à lire.',
        );
      }

      const now = new Date();

      const datePart = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-');

      const timePart = [
        String(now.getHours()).padStart(2, '0'),
        String(now.getMinutes()).padStart(2, '0'),
        String(now.getSeconds()).padStart(2, '0'),
      ].join('-');

      const fileName =
        `LifeArtStaff_Backup_${datePart}_${timePart}.db`;

      const backupFile = new File(
        Paths.cache,
        fileName,
      );

      backupFile.create({
        overwrite: true,
      });

      await backupFile.write(databaseBytes);

      if (!backupFile.exists || backupFile.size <= 0) {
        throw new Error(
          'Impossible de créer le fichier de sauvegarde.',
        );
      }

      console.log(
        '[BACKUP] File created:',
        backupFile.uri,
      );

      const sharingAvailable =
        await Sharing.isAvailableAsync();

      if (!sharingAvailable) {
        throw new Error(
          'Le partage de fichiers n’est pas disponible sur cet appareil.',
        );
      }

      setBackupOperation(null);

      await Sharing.shareAsync(
        backupFile.uri,
        {
          mimeType: 'application/octet-stream',
          dialogTitle: 'Sauvegarder Life’s Art Staff',
          UTI: 'public.database',
        },
      );

      console.log('[BACKUP] Completed successfully.');

    } catch (error) {
      console.error('[BACKUP ERROR]', error);

      setBackupOperation(null);

      showModal({
        title: 'Échec de la sauvegarde',
        message:
          error instanceof Error
            ? error.message
            : 'Une erreur est survenue pendant la sauvegarde.',
        icon: 'alert-circle-outline',
        confirmText: 'Compris',
      });
    }
  };

  // =====================================================
  // VALIDATE BACKUP DATABASE
  // =====================================================

  const validateBackup = async (
    bytes: Uint8Array,
  ): Promise<SQLite.SQLiteDatabase> => {
    if (!bytes || bytes.length === 0) {
      throw new Error(
        'Le fichier sélectionné est vide.',
      );
    }

    const importedDatabase =
      await SQLite.deserializeDatabaseAsync(bytes);

    try {
      const integrity =
        await importedDatabase.getFirstAsync<{
          integrity_check: string;
        }>(
          'PRAGMA integrity_check',
        );

      if (
        !integrity ||
        integrity.integrity_check !== 'ok'
      ) {
        throw new Error(
          'Le fichier de sauvegarde est endommagé.',
        );
      }

      const requiredTables = [
        'users',
        'employees',
        'attendance',
        'settings',
      ];

      const tables =
        await importedDatabase.getAllAsync<{
          name: string;
        }>(
          `SELECT name
           FROM sqlite_master
           WHERE type = 'table'`,
        );

      const tableNames = tables.map(
        (table) => table.name,
      );

      for (const table of requiredTables) {
        if (!tableNames.includes(table)) {
          throw new Error(
            `Sauvegarde incompatible : table "${table}" introuvable.`,
          );
        }
      }

      const foreignKeys =
        await importedDatabase.getAllAsync<{
          table: string;
        }>(
          'PRAGMA foreign_key_check',
        );

      if (foreignKeys.length > 0) {
        throw new Error(
          'La sauvegarde contient des relations SQLite invalides.',
        );
      }

      return importedDatabase;

    } catch (error) {
      await importedDatabase.closeAsync();
      throw error;
    }
  };

  // =====================================================
  // SELECT BACKUP FILE
  // =====================================================

  const handleSelectBackup = async () => {
    if (backupOperation !== null) return;

    try {
      const selectedFile = await File.pickFileAsync({
        mimeTypes: [
          'application/octet-stream',
          'application/x-sqlite3',
          'application/vnd.sqlite3',
          '*/*',
        ],
      });

      if (!selectedFile) return;

      const backupBytes = await selectedFile.bytes();

      const validationDatabase =
        await validateBackup(backupBytes);

      await validationDatabase.closeAsync();

      restoreDataRef.current = backupBytes;

      showModal({
        title: 'Confirmer la restauration',
        message:
          'Attention ! La restauration va remplacer les données actuelles de Life’s Art Staff par celles du fichier sélectionné.\n\nLes employés, les présences et les paramètres actuels seront remplacés.\n\nVoulez-vous continuer ?',
        icon: 'warning-outline',
        confirmText: 'Restaurer',
        cancelText: 'Annuler',
        danger: true,
        onConfirm: performRestore,
      });

    } catch (error) {
      console.error('[BACKUP PICKER ERROR]', error);

      restoreDataRef.current = null;

      showModal({
        title: 'Fichier invalide',
        message:
          error instanceof Error
            ? error.message
            : 'Impossible de lire le fichier de sauvegarde.',
        icon: 'alert-circle-outline',
        confirmText: 'Compris',
      });
    }
  };

  // =====================================================
  // DATABASE RESTORE
  // =====================================================

  const performRestore = async () => {
    if (backupOperation !== null) return;

    const backupBytes = restoreDataRef.current;

    if (!backupBytes) {
      setModalVisible(false);

      showModal({
        title: 'Erreur',
        message:
          'Aucun fichier de sauvegarde valide n’a été sélectionné.',
        icon: 'alert-circle-outline',
        confirmText: 'Compris',
      });

      return;
    }

    setModalVisible(false);
    setBackupOperation('restore');

    let importedDatabase:
      SQLite.SQLiteDatabase | null = null;

    let temporaryDatabase:
      SQLite.SQLiteDatabase | null = null;

    let destinationDatabase:
      SQLite.SQLiteDatabase | null = null;

    try {
      console.log('[RESTORE] Starting database restoration...');

      importedDatabase =
        await validateBackup(backupBytes);

      try {
        await SQLite.deleteDatabaseAsync(
          RESTORE_TEMP_DATABASE,
        );
      } catch {
        // Database temporaire inexistante.
      }

      temporaryDatabase =
        await SQLite.openDatabaseAsync(
          RESTORE_TEMP_DATABASE,
        );

      await temporaryDatabase.execAsync(
        'PRAGMA foreign_keys = OFF;',
      );

      await SQLite.backupDatabaseAsync({
        sourceDatabase: importedDatabase,
        sourceDatabaseName: 'main',
        destDatabase: temporaryDatabase,
        destDatabaseName: 'main',
      });

      const tempIntegrity =
        await temporaryDatabase.getFirstAsync<{
          integrity_check: string;
        }>(
          'PRAGMA integrity_check',
        );

      if (
        !tempIntegrity ||
        tempIntegrity.integrity_check !== 'ok'
      ) {
        throw new Error(
          'La copie temporaire de la sauvegarde est invalide.',
        );
      }

      await closeDatabase();

      await SQLite.deleteDatabaseAsync(
        DATABASE_NAME,
      );

      destinationDatabase =
        await SQLite.openDatabaseAsync(
          DATABASE_NAME,
        );

      await destinationDatabase.execAsync(
        'PRAGMA foreign_keys = OFF;',
      );

      await SQLite.backupDatabaseAsync({
        sourceDatabase: temporaryDatabase,
        sourceDatabaseName: 'main',
        destDatabase: destinationDatabase,
        destDatabaseName: 'main',
      });

      const restoredIntegrity =
        await destinationDatabase.getFirstAsync<{
          integrity_check: string;
        }>(
          'PRAGMA integrity_check',
        );

      if (
        !restoredIntegrity ||
        restoredIntegrity.integrity_check !== 'ok'
      ) {
        throw new Error(
          'La base restaurée n’a pas passé le contrôle d’intégrité.',
        );
      }

      await destinationDatabase.closeAsync();
      destinationDatabase = null;

      await temporaryDatabase.closeAsync();
      temporaryDatabase = null;

      await importedDatabase.closeAsync();
      importedDatabase = null;

      await resetDatabaseConnection();

      await initializeDatabase();

      restoreDataRef.current = null;

      setBackupOperation(null);

      console.log('[RESTORE] Completed successfully.');

      showModal({
        title: 'Restauration réussie',
        message:
          'Les données de votre sauvegarde ont été restaurées avec succès.\n\nVeuillez redémarrer l’application pour actualiser tous les écrans.',
        icon: 'checkmark-circle-outline',
        confirmText: 'Compris',
      });

    } catch (error) {
      console.error('[RESTORE ERROR]', error);

      try {
        if (destinationDatabase) {
          await destinationDatabase.closeAsync();
        }
      } catch {}

      try {
        if (temporaryDatabase) {
          await temporaryDatabase.closeAsync();
        }
      } catch {}

      try {
        if (importedDatabase) {
          await importedDatabase.closeAsync();
        }
      } catch {}

      try {
        await resetDatabaseConnection();
        await initializeDatabase();
      } catch (reconnectError) {
        console.error(
          '[RESTORE RECONNECT ERROR]',
          reconnectError,
        );
      }

      setBackupOperation(null);
      restoreDataRef.current = null;

      showModal({
        title: 'Échec de la restauration',
        message:
          error instanceof Error
            ? error.message
            : 'Une erreur est survenue pendant la restauration.',
        icon: 'alert-circle-outline',
        confirmText: 'Compris',
      });
    }
  };

  // =====================================================
  // LOGOUT
  // =====================================================

  const performLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setModalVisible(false);

    try {
      await SecureStore.deleteItemAsync(SESSION_KEY);

      console.log('[LOGOUT] Session supprimée.');

    } catch (error) {
      console.error('[LOGOUT ERROR]', error);

    } finally {
      setModalVisible(false);
      setLoggingOut(false);

      router.replace('/login');
    }
  };

  const handleLogout = () => {
    if (loggingOut) return;

    showModal({
      title: 'Déconnexion',
      message:
        'Voulez-vous vraiment vous déconnecter de votre compte ?',
      icon: 'log-out-outline',
      confirmText: 'Se déconnecter',
      cancelText: 'Annuler',
      danger: true,
      onConfirm: performLogout,
    });
  };

  // =====================================================
  // CUSTOM MODAL CONTENT
  // =====================================================

  const renderModal = () => (
    <Modal
      visible={modalVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={closeModal}
    >
      <View style={styles.modalOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={closeModal}
          disabled={
            loggingOut ||
            backupOperation !== null
          }
        />

        <View
          style={[
            styles.modalCard,
            { backgroundColor: pageColors.card },
          ]}
        >
          <View
            style={[
              styles.modalIconContainer,
              {
                backgroundColor: modalConfig.danger
                  ? '#FCEAEA'
                  : isDark
                    ? pageColors.surface
                    : '#FFF8DF',
              },
            ]}
          >
            <Ionicons
              name={modalConfig.icon}
              size={30}
              color={
                modalConfig.danger
                  ? pageColors.danger
                  : pageColors.primaryDark
              }
            />
          </View>

          <Text
            style={[
              styles.modalTitle,
              { color: pageColors.text },
            ]}
          >
            {modalConfig.title}
          </Text>

          <Text
            style={[
              styles.modalMessage,
              { color: pageColors.secondary },
            ]}
          >
            {modalConfig.message}
          </Text>

          <View style={styles.modalButtons}>
            {modalConfig.cancelText && (
              <Pressable
                style={[
                  styles.modalButton,
                  {
                    backgroundColor: pageColors.surface,
                    borderColor: pageColors.border,
                  },
                ]}
                onPress={closeModal}
                disabled={
                  loggingOut ||
                  backupOperation !== null
                }
              >
                <Text
                  style={[
                    styles.cancelButtonText,
                    { color: pageColors.text },
                  ]}
                >
                  {modalConfig.cancelText}
                </Text>
              </Pressable>
            )}

            <Pressable
              style={[
                styles.modalButton,
                {
                  backgroundColor: modalConfig.danger
                    ? pageColors.danger
                    : pageColors.primary,
                },
              ]}
              disabled={
                loggingOut ||
                backupOperation !== null
              }
              onPress={() => {
                if (modalConfig.onConfirm) {
                  void modalConfig.onConfirm();
                } else {
                  closeModal();
                }
              }}
            >
              {loggingOut ||
              backupOperation !== null ? (
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                />
              ) : (
                <Text
                  style={[
                    styles.confirmButtonText,
                    {
                      color: modalConfig.danger
                        ? '#FFFFFF'
                        : '#171923',
                    },
                  ]}
                >
                  {modalConfig.confirmText || 'OK'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: pageColors.background },
      ]}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={pageColors.background}
      />

      {renderModal()}

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}

        <View style={styles.header}>
          <View style={styles.headerTextContainer}>
            <Text
              style={[
                styles.headerBrand,
                { color: pageColors.primaryDark },
              ]}
            >
              LIFE'S ART STAFF
            </Text>

            <Text
              style={[
                styles.headerTitle,
                { color: pageColors.text },
              ]}
            >
              Paramètres
            </Text>

            <Text
              style={[
                styles.headerSubtitle,
                { color: pageColors.secondary },
              ]}
            >
              Gérez votre application
            </Text>
          </View>
        </View>

        {/* BANNIÈRE */}

        <View
          style={[
            styles.banner,
            { backgroundColor: pageColors.primary },
          ]}
        >
          <View style={styles.bannerLogoBox}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.bannerLogo}
              resizeMode="contain"
            />
          </View>

          <View style={styles.bannerInfo}>
            <Text style={styles.bannerTitle}>
              Life's Art
            </Text>

            <Text style={styles.bannerSubtitle}>
              Management System
            </Text>

            <View style={styles.bannerStatusRow}>
              <View style={styles.bannerStatusDot} />

              <Text style={styles.bannerStatusText}>
                Application active
              </Text>
            </View>
          </View>
        </View>

        {/* PRÉFÉRENCES */}

        <View style={styles.sectionTitleRow}>
          <View
            style={[
              styles.sectionBar,
              { backgroundColor: pageColors.primary },
            ]}
          />

          <Text
            style={[
              styles.sectionHeading,
              { color: pageColors.secondary },
            ]}
          >
            PRÉFÉRENCES
          </Text>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: pageColors.card,
              borderColor: pageColors.border,
            },
          ]}
        >
          <View style={styles.toggleRow}>
            <View style={styles.toggleTextContainer}>
              <Text
                style={[
                  styles.menuTitle,
                  { color: pageColors.text },
                ]}
              >
                Mode sombre
              </Text>

              <Text
                style={[
                  styles.menuSubtitle,
                  { color: pageColors.secondary },
                ]}
              >
                {isDark
                  ? 'Interface sombre activée'
                  : 'Interface claire activée'}
              </Text>
            </View>

            <Switch
              value={isDark}
              onValueChange={handleDarkToggle}
              trackColor={{
                false: '#D9DCE3',
                true: pageColors.primary,
              }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#D9DCE3"
            />
          </View>
        </View>

        {/* SAUVEGARDE ET RESTAURATION */}

        <View style={styles.sectionTitleRow}>
          <View
            style={[
              styles.sectionBar,
              { backgroundColor: pageColors.primary },
            ]}
          />

          <Text
            style={[
              styles.sectionHeading,
              { color: pageColors.secondary },
            ]}
          >
            SAUVEGARDE ET RESTAURATION
          </Text>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: pageColors.card,
              borderColor: pageColors.border,
            },
          ]}
        >
          {/* SAUVEGARDE */}

          <Pressable
            style={styles.backupAction}
            onPress={performBackup}
            disabled={backupOperation !== null}
          >
            <View
              style={[
                styles.backupIcon,
                {
                  backgroundColor: isDark
                    ? '#332B13'
                    : '#FFF4D1',
                },
              ]}
            >
              {backupOperation === 'backup' ? (
                <ActivityIndicator
                  color={pageColors.primaryDark}
                  size="small"
                />
              ) : (
                <Ionicons
                  name="cloud-upload-outline"
                  size={23}
                  color={pageColors.primaryDark}
                />
              )}
            </View>

            <View style={styles.backupTextContainer}>
              <Text
                style={[
                  styles.menuTitle,
                  { color: pageColors.text },
                ]}
              >
                Sauvegarder les données
              </Text>

              <Text
                style={[
                  styles.menuSubtitle,
                  { color: pageColors.secondary },
                ]}
              >
                Exporter toute la base SQLite en fichier .db
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={pageColors.secondary}
            />
          </Pressable>

          <View
            style={[
              styles.separator,
              { backgroundColor: pageColors.border },
            ]}
          />

          {/* RESTAURATION */}

          <Pressable
            style={styles.backupAction}
            onPress={handleSelectBackup}
            disabled={backupOperation !== null}
          >
            <View
              style={[
                styles.backupIcon,
                {
                  backgroundColor: isDark
                    ? '#173426'
                    : '#E6F7EC',
                },
              ]}
            >
              {backupOperation === 'restore' ? (
                <ActivityIndicator
                  color={pageColors.success}
                  size="small"
                />
              ) : (
                <Ionicons
                  name="cloud-download-outline"
                  size={23}
                  color={pageColors.success}
                />
              )}
            </View>

            <View style={styles.backupTextContainer}>
              <Text
                style={[
                  styles.menuTitle,
                  { color: pageColors.text },
                ]}
              >
                Restaurer une sauvegarde
              </Text>

              <Text
                style={[
                  styles.menuSubtitle,
                  { color: pageColors.secondary },
                ]}
              >
                Importer un fichier de sauvegarde .db
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={pageColors.secondary}
            />
          </Pressable>

          <View
            style={[
              styles.backupInfo,
              {
                backgroundColor: isDark
                  ? '#171717'
                  : '#F5F6F8',
              },
            ]}
          >
            <Ionicons
              name="information-circle-outline"
              size={17}
              color={pageColors.secondary}
            />

            <Text
              style={[
                styles.backupInfoText,
                { color: pageColors.secondary },
              ]}
            >
              La sauvegarde contient les employés,
              les présences, les utilisateurs et les
              paramètres. Conservez votre fichier .db
              dans un endroit sûr.
            </Text>
          </View>
        </View>

        {/* SESSION */}

        <View style={styles.sectionTitleRow}>
          <View
            style={[
              styles.sectionBar,
              { backgroundColor: pageColors.primary },
            ]}
          />

          <Text
            style={[
              styles.sectionHeading,
              { color: pageColors.secondary },
            ]}
          >
            SESSION
          </Text>
        </View>

        <Pressable
          style={[
            styles.logoutCard,
            {
              backgroundColor: pageColors.card,
              borderColor: pageColors.danger,
            },
          ]}
          onPress={handleLogout}
          disabled={loggingOut}
        >
          <View style={styles.toggleTextContainer}>
            <Text
              style={[
                styles.logoutTitle,
                { color: pageColors.danger },
              ]}
            >
              Déconnexion
            </Text>

            <Text
              style={[
                styles.logoutSubtitle,
                { color: pageColors.secondary },
              ]}
            >
              Se déconnecter de votre compte
            </Text>
          </View>

          <Ionicons
            name="log-out-outline"
            size={22}
            color={pageColors.danger}
          />
        </Pressable>

        {/* FOOTER */}

        <View
          style={[
            styles.footerDivider,
            { backgroundColor: pageColors.primary },
          ]}
        />

        <Text
          style={[
            styles.footerTitle,
            { color: pageColors.text },
          ]}
        >
          Life's Art Staff
        </Text>

        <Text
          style={[
            styles.footerVersion,
            { color: pageColors.secondary },
          ]}
        >
          Version {APP_VERSION}
        </Text>

        <Text
          style={[
            styles.footerCopy,
            { color: pageColors.secondary },
          ]}
        >
          © 2026 Life's Art. Tous droits réservés.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  container: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 110,
  },

  // HEADER

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  headerTextContainer: {
    flex: 1,
  },

  headerBrand: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.3,
    marginBottom: 5,
  },

  headerTitle: {
    fontSize: 26,
    fontWeight: '900',
  },

  headerSubtitle: {
    fontSize: 13,
    marginTop: 4,
  },

  // BANNER

  banner: {
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 26,
    minHeight: 110,
  },

  bannerLogoBox: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  bannerLogo: {
    width: '88%',
    height: '88%',
  },

  bannerInfo: {
    flex: 1,
    marginLeft: 14,
  },

  bannerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#171923',
  },

  bannerSubtitle: {
    fontSize: 13,
    color: '#3F3816',
    marginTop: 3,
  },

  bannerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },

  bannerStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#171923',
  },

  bannerStatusText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#171923',
  },

  // SECTION

  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },

  sectionBar: {
    width: 4,
    height: 20,
    borderRadius: 3,
  },

  sectionHeading: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  // CARD

  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 22,
  },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },

  toggleTextContainer: {
    flex: 1,
  },

  menuTitle: {
    fontSize: 15,
    fontWeight: '900',
  },

  menuSubtitle: {
    fontSize: 12.5,
    marginTop: 4,
  },

  separator: {
    height: 1,
    marginVertical: 6,
  },

  // BACKUP

  backupAction: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 70,
    gap: 12,
  },

  backupIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backupTextContainer: {
    flex: 1,
  },

  backupInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 12,
    gap: 8,
    marginTop: 14,
  },

  backupInfoText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 18,
  },

  // LOGOUT

  logoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 22,
  },

  logoutTitle: {
    fontSize: 16,
    fontWeight: '900',
  },

  logoutSubtitle: {
    fontSize: 12.5,
    marginTop: 4,
  },

  // FOOTER

  footerDivider: {
    width: 44,
    height: 3,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
    marginTop: 4,
  },

  footerTitle: {
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '900',
  },

  footerVersion: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 4,
  },

  footerCopy: {
    textAlign: 'center',
    fontSize: 11,
    marginTop: 8,
  },

  // CUSTOM MODAL

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },

  modalCard: {
    width: '100%',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    elevation: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: {
      width: 0,
      height: 8,
    },
  },

  modalIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },

  modalMessage: {
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
  },

  modalButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 24,
  },

  modalButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
  },

  cancelButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },

  confirmButtonText: {
    fontSize: 13,
    fontWeight: '900',
  },
});