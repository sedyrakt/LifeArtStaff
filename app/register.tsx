
/**
 * LIFE'S ART STAFF
 * REGISTER SCREEN
 * Offline Account Creation
 *
 * THEME CONTEXT — LIGHT / DARK
 * CUSTOM POPUP — NO NATIVE ALERT
 * FRENCH MESSAGES
 */

import React, { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';

import {
  createUser,
  hasUsers,
  loginUser,
} from '../database';

import { useTheme } from '../contexts/ThemeContext';

// ==========================================
// CONSTANTS
// ==========================================

const COLORS = {
  yellow: '#F4C542',
  yellowDark: '#D9A900',
  danger: '#DC2626',
  success: '#16A34A',
  warning: '#D9A900',
  white: '#FFFFFF',
  black: '#000000',
};

const SESSION_KEY = 'lifeart_staff_session';

// ==========================================
// COMPONENT
// ==========================================

export default function RegisterScreen() {
  const { isDark, colors } = useTheme();

  // ========================================
  // DYNAMIC THEME
  // ========================================

  const theme = useMemo(() => ({
    background: isDark ? '#000000' : '#F5F6FA',
    card: isDark ? '#111111' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#171717',
    muted: isDark ? '#B3B3B3' : '#777777',
    border: isDark ? '#292929' : '#E5E7EB',
    input: isDark ? '#1A1A1A' : '#F1F2F6',
    primary: colors.primary,
    primaryDark: colors.primaryDark,
  }), [isDark, colors]);

  const styles = useMemo(
    () => createStyles(theme),
    [theme],
  );

  // ========================================
  // FORM STATES
  // ========================================

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [hasAccount, setHasAccount] = useState(false);

  const [errors, setErrors] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    terms: '',
  });

  // ========================================
  // CUSTOM POPUP STATES
  // ========================================

  const [popupVisible, setPopupVisible] = useState(false);

  const [popupType, setPopupType] = useState<
    'success' | 'error' | 'warning'
  >('error');

  const [popupTitle, setPopupTitle] = useState('');
  const [popupMessage, setPopupMessage] = useState('');
  const [popupButton, setPopupButton] = useState('Compris');

  const [popupAction, setPopupAction] = useState<
    (() => void) | null
  >(null);

  // ========================================
  // CUSTOM POPUP FUNCTION
  // ========================================

  const showPopup = (
    type: 'success' | 'error' | 'warning',
    title: string,
    message: string,
    button = 'Compris',
    action?: () => void,
  ) => {
    setPopupType(type);
    setPopupTitle(title);
    setPopupMessage(message);
    setPopupButton(button);
    setPopupAction(() => action || null);
    setPopupVisible(true);
  };

  const closePopup = () => {
    setPopupVisible(false);

    const action = popupAction;

    setPopupAction(null);

    if (action) {
      action();
    }
  };

  // ========================================
  // POPUP COLORS AND ICONS
  // ========================================

  const popupColors = {
    success: COLORS.success,
    error: COLORS.danger,
    warning: COLORS.warning,
  };

  const popupIcons = {
    success: 'checkmark-circle',
    error: 'close-circle',
    warning: 'alert-circle',
  } as const;

  // ========================================
  // CHECK EXISTING USERS
  // ========================================

  useEffect(() => {
    let mounted = true;

    const checkExistingUsers = async () => {
      try {
        const result = await hasUsers();

        if (mounted) {
          setHasAccount(result);
        }
      } catch (error) {
        console.error('[REGISTER] Check users error:', error);

        if (mounted) {
          showPopup(
            'error',
            'Erreur de vérification',
            'Impossible de vérifier la base de données. Veuillez réessayer.',
          );
        }
      } finally {
        if (mounted) {
          setChecking(false);
        }
      }
    };

    checkExistingUsers();

    return () => {
      mounted = false;
    };
  }, []);

  // ========================================
  // UPDATE ERROR
  // ========================================

  const updateError = (
    field: keyof typeof errors,
    message: string,
  ) => {
    setErrors(previous => ({
      ...previous,
      [field]: message,
    }));
  };

  // ========================================
  // VALIDATION
  // ========================================

  const validate = (): boolean => {
    const newErrors = {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      terms: '',
    };

    if (!name.trim()) {
      newErrors.name = 'Le nom complet est obligatoire.';
    } else if (name.trim().length < 3) {
      newErrors.name = 'Veuillez saisir au moins 3 caractères.';
    }

    if (!email.trim()) {
      newErrors.email = 'L’adresse e-mail est obligatoire.';
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      newErrors.email = 'Veuillez saisir une adresse e-mail valide.';
    }

    if (!password) {
      newErrors.password = 'Le mot de passe est obligatoire.';
    } else if (password.length < 8) {
      newErrors.password = 'Le mot de passe doit contenir au moins 8 caractères.';
    }

    if (!confirmPassword) {
      newErrors.confirmPassword =
        'Veuillez confirmer votre mot de passe.';
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword =
        'Les mots de passe ne correspondent pas.';
    }

    if (!acceptedTerms) {
      newErrors.terms =
        'Veuillez accepter les conditions d’utilisation.';
    }

    setErrors(newErrors);

    return !Object.values(newErrors).some(Boolean);
  };

  // ========================================
  // REGISTER
  // ========================================

  const handleRegister = async () => {
    if (loading || checking) return;

    if (!validate()) return;

    setLoading(true);

    try {
      await createUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      const user = await loginUser(
        email.trim().toLowerCase(),
        password,
      );

      const session = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        photo_uri: user.photo_uri,
      };

      await SecureStore.setItemAsync(
        SESSION_KEY,
        JSON.stringify(session),
      );

      showPopup(
        'success',
        'Inscription réussie',
        user.role === 'admin'
          ? 'Votre compte administrateur a été créé avec succès.'
          : 'Votre compte a été créé avec succès.',
        'Continuer',
        () => router.replace('/(tabs)'),
      );

    } catch (error: any) {
      console.error('[REGISTER] Error:', error);

      showPopup(
        'error',
        'Inscription impossible',
        error?.message || 'Une erreur est survenue lors de la création du compte. Veuillez réessayer.',
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // INPUT COMPONENT
  // ========================================

  const renderInput = (
    label: string,
    placeholder: string,
    value: string,
    onChangeText: (value: string) => void,
    error: string,
    options?: {
      secure?: boolean;
      visible?: boolean;
      toggle?: () => void;
      keyboard?: 'default' | 'email-address';
    },
  ) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.label}>
        {label}
      </Text>

      <View
        style={[
          styles.inputContainer,
          {
            borderColor: error
              ? COLORS.danger
              : theme.border,
          },
        ]}
      >
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={theme.muted}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={
            options?.secure && !options.visible
          }
          keyboardType={
            options?.keyboard ?? 'default'
          }
          autoCapitalize={
            options?.keyboard === 'email-address'
              ? 'none'
              : 'words'
          }
          autoCorrect={false}
          editable={!loading}
        />

        {options?.toggle && (
          <TouchableOpacity
            onPress={options.toggle}
            disabled={loading}
            hitSlop={10}
          >
            <Ionicons
              name={
                options.visible
                  ? 'eye-off-outline'
                  : 'eye-outline'
              }
              size={22}
              color={theme.muted}
            />
          </TouchableOpacity>
        )}
      </View>

      {!!error && (
        <Text style={styles.errorText}>
          {error}
        </Text>
      )}
    </View>
  );

  // ========================================
  // LOADING SCREEN
  // ========================================

  if (checking) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={theme.background}
        />

        <ActivityIndicator
          size="large"
          color={theme.primary}
        />

        <Text style={styles.loadingText}>
          Vérification en cours...
        </Text>
      </View>
    );
  }

  // ========================================
  // MAIN UI
  // ========================================

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.background}
      />

      {/* ================================== */}
      {/* CUSTOM POPUP */}
      {/* ================================== */}

      <Modal
        visible={popupVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closePopup}
      >
        <View
          style={[
            styles.popupOverlay,
            {
              backgroundColor: 'rgba(0,0,0,0.65)',
            },
          ]}
        >
          <View
            style={[
              styles.popupCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
          >
            <View
              style={[
                styles.popupIconContainer,
                {
                  backgroundColor:
                    popupColors[popupType] + '18',
                },
              ]}
            >
              <Ionicons
                name={popupIcons[popupType]}
                size={42}
                color={popupColors[popupType]}
              />
            </View>

            <Text
              style={[
                styles.popupTitle,
                { color: theme.text },
              ]}
            >
              {popupTitle}
            </Text>

            <Text
              style={[
                styles.popupMessage,
                { color: theme.muted },
              ]}
            >
              {popupMessage}
            </Text>

            <TouchableOpacity
              style={styles.popupButton}
              onPress={closePopup}
              activeOpacity={0.85}
            >
              <Text style={styles.popupButtonText}>
                {popupButton}
              </Text>

              <Ionicons
                name={
                  popupType === 'success'
                    ? 'arrow-forward'
                    : 'checkmark'
                }
                size={19}
                color="#171717"
              />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ================================== */}
      {/* KEYBOARD */}
      {/* ================================== */}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>

            {/* BRAND / LOGO */}

            <View style={styles.brandContainer}>
              <View style={styles.logoBox}>
                <Image
                  source={require('../assets/logo.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>

              <Text style={styles.brandTitle}>
                LIFE'S ART
              </Text>

              <View style={styles.brandDivider} />
            </View>

            {/* REGISTER CARD */}

            <View style={styles.card}>
              <View style={styles.headingContainer}>
                <Text style={styles.title}>
                  Créer un compte
                </Text>

                <Text style={styles.subtitle}>
                  Remplissez les informations pour créer votre compte professionnel.
                </Text>
              </View>

              {/* NAME */}

              {renderInput(
                'Nom complet',
                'Nom complet',
                name,
                value => {
                  setName(value);
                  updateError('name', '');
                },
                errors.name,
              )}

              {/* EMAIL */}

              {renderInput(
                'Adresse e-mail',
                'Adresse e-mail',
                email,
                value => {
                  setEmail(value);
                  updateError('email', '');
                },
                errors.email,
                {
                  keyboard: 'email-address',
                },
              )}

              {/* PASSWORD */}

              {renderInput(
                'Mot de passe',
                'Minimum 8 caractères',
                password,
                value => {
                  setPassword(value);
                  updateError('password', '');
                },
                errors.password,
                {
                  secure: true,
                  visible: showPassword,
                  toggle: () =>
                    setShowPassword(previous => !previous),
                },
              )}

              {/* CONFIRM PASSWORD */}

              {renderInput(
                'Confirmer le mot de passe',
                'Confirmez votre mot de passe',
                confirmPassword,
                value => {
                  setConfirmPassword(value);
                  updateError('confirmPassword', '');
                },
                errors.confirmPassword,
                {
                  secure: true,
                  visible: showConfirmPassword,
                  toggle: () =>
                    setShowConfirmPassword(previous => !previous),
                },
              )}

              {/* PASSWORD INFO */}

              <View style={styles.infoRow}>
                <Ionicons
                  name="information-circle-outline"
                  size={16}
                  color={theme.muted}
                />

                <Text style={styles.infoText}>
                  Au moins 8 caractères
                </Text>
              </View>

              {/* TERMS CHECKBOX */}

              <Pressable
                style={styles.termsRow}
                onPress={() => {
                  setAcceptedTerms(previous => !previous);
                  updateError('terms', '');
                }}
                disabled={loading}
              >
                <View
                  style={[
                    styles.checkbox,
                    acceptedTerms && styles.checkboxActive,
                  ]}
                >
                  {acceptedTerms && (
                    <Ionicons
                      name="checkmark"
                      size={16}
                      color="#171717"
                    />
                  )}
                </View>

                <Text style={styles.termsText}>
                  J’accepte les conditions d’utilisation et la politique de confidentialité.
                </Text>
              </Pressable>

              {!!errors.terms && (
                <Text style={styles.errorText}>
                  {errors.terms}
                </Text>
              )}

              {/* REGISTER BUTTON */}

              <TouchableOpacity
                style={[
                  styles.registerButton,
                  loading && styles.disabledButton,
                ]}
                onPress={handleRegister}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color="#171717" />
                ) : (
                  <View style={styles.registerButtonInner}>
                    <Text style={styles.registerButtonText}>
                      Créer mon compte
                    </Text>

                    <Ionicons
                      name="arrow-forward"
                      size={22}
                      color="#171717"
                    />
                  </View>
                )}
              </TouchableOpacity>

              {/* LOGIN LINK */}

              <View style={styles.loginContainer}>
                <Text style={styles.loginText}>
                  Vous avez déjà un compte ?{' '}

                  <Text
                    style={styles.loginLink}
                    onPress={() =>
                      !loading && router.replace('/login')
                    }
                  >
                    Se connecter
                  </Text>
                </Text>
              </View>
            </View>

            {/* BOTTOM DECORATION */}

            <View style={styles.bottomDivider} />

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ==========================================
// DYNAMIC STYLES
// ==========================================

function createStyles(theme: {
  background: string;
  card: string;
  text: string;
  muted: string;
  border: string;
  input: string;
  primary: string;
  primaryDark: string;
}) {
  return StyleSheet.create({
    flex: {
      flex: 1,
    },

    container: {
      flex: 1,
      backgroundColor: theme.background,
    },

    loadingScreen: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.background,
    },

    loadingText: {
      color: theme.muted,
      marginTop: 12,
      fontSize: 13,
    },

    scrollContent: {
      flexGrow: 1,
      paddingVertical: 40,
      paddingHorizontal: 20,
    },

    content: {
      width: '100%',
      maxWidth: 460,
      alignSelf: 'center',
    },

    // CUSTOM POPUP

    popupOverlay: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 25,
    },

    popupCard: {
      width: '100%',
      maxWidth: 360,
      borderRadius: 24,
      borderWidth: 1,
      padding: 26,
      alignItems: 'center',
      elevation: 15,
      shadowColor: '#000000',
      shadowOpacity: 0.25,
      shadowRadius: 20,
      shadowOffset: {
        width: 0,
        height: 10,
      },
    },

    popupIconContainer: {
      width: 76,
      height: 76,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 20,
    },

    popupTitle: {
      fontSize: 21,
      fontWeight: '900',
      textAlign: 'center',
      marginBottom: 10,
    },

    popupMessage: {
      fontSize: 14,
      lineHeight: 22,
      textAlign: 'center',
      marginBottom: 24,
    },

    popupButton: {
      width: '100%',
      minHeight: 52,
      borderRadius: 14,
      backgroundColor: COLORS.yellow,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },

    popupButtonText: {
      color: '#171717',
      fontSize: 14,
      fontWeight: '900',
    },

    // BRAND

    brandContainer: {
      alignItems: 'center',
      marginBottom: 26,
    },

    logoBox: {
      width: 72,
      height: 72,
      borderRadius: 100,
      borderWidth: 3,
      borderColor: theme.primary,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#FFFFFF',
      overflow: 'hidden',
      marginBottom: 18,
      elevation: 3,
      shadowColor: theme.primary,
      shadowOpacity: 0.25,
      shadowRadius: 12,
      shadowOffset: {
        width: 0,
        height: 6,
      },
    },

    logoImage: {
      width: '90%',
      height: '90%',
      borderRadius: 100,
    },

    brandTitle: {
      fontSize: 26,
      fontWeight: '900',
      letterSpacing: 1.5,
      color: theme.text,
    },

    brandDivider: {
      width: 44,
      height: 3,
      borderRadius: 3,
      backgroundColor: theme.primary,
      marginTop: 14,
    },

    // CARD

    card: {
      padding: 24,
      borderRadius: 24,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
      elevation: 4,
      shadowColor: '#000000',
      shadowOpacity: 0.06,
      shadowRadius: 14,
      shadowOffset: {
        width: 0,
        height: 6,
      },
    },

    headingContainer: {
      marginBottom: 24,
    },

    title: {
      fontSize: 26,
      fontWeight: '900',
      marginBottom: 8,
      color: theme.primary,
    },

    subtitle: {
      fontSize: 13.5,
      lineHeight: 20,
      color: theme.muted,
    },

    // INPUTS

    fieldContainer: {
      marginBottom: 18,
    },

    label: {
      fontSize: 13,
      fontWeight: '700',
      marginBottom: 8,
      color: theme.text,
    },

    inputContainer: {
      minHeight: 54,
      borderWidth: 1,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      gap: 10,
      backgroundColor: theme.input,
    },

    input: {
      flex: 1,
      height: 52,
      fontSize: 14,
      color: theme.text,
    },

    errorText: {
      fontSize: 12,
      color: COLORS.danger,
      marginTop: 6,
    },

    // INFO

    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: -6,
      marginBottom: 14,
    },

    infoText: {
      fontSize: 12,
      color: theme.muted,
    },

    // TERMS

    termsRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginBottom: 8,
    },

    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 7,
      borderWidth: 1.5,
      borderColor: theme.border,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 1,
    },

    checkboxActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },

    termsText: {
      flex: 1,
      fontSize: 12.5,
      lineHeight: 18,
      color: theme.muted,
    },

    // REGISTER BUTTON

    registerButton: {
      minHeight: 56,
      backgroundColor: theme.primary,
      borderRadius: 14,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 8,
    },

    registerButtonInner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },

    disabledButton: {
      opacity: 0.6,
    },

    registerButtonText: {
      fontSize: 16,
      fontWeight: '900',
      color: '#171717',
    },

    // LOGIN

    loginContainer: {
      alignItems: 'center',
      marginTop: 22,
    },

    loginText: {
      fontSize: 13.5,
      color: theme.muted,
    },

    loginLink: {
      color: theme.primary,
      fontWeight: '900',
    },

    // BOTTOM

    bottomDivider: {
      width: 44,
      height: 3,
      borderRadius: 3,
      backgroundColor: theme.primary,
      alignSelf: 'center',
      marginTop: 22,
    },
  });
}
