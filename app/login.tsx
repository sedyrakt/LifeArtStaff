
/**
 * LIFE'S ART STAFF
 * LOGIN SCREEN
 *
 * ThemeContext — Light / Dark
 * Offline Authentication
 * SQLite + SecureStore
 * Custom Popup — No Native Alert
 * Messages en français
 */

import React, { useState } from 'react';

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
  loginUser,
  hasUsers,
} from '../database';

import { useTheme } from '../contexts/ThemeContext';

// ==========================================
// CONSTANTS
// ==========================================

const YELLOW = '#F4C542';
const YELLOW_DARK = '#D9A900';
const DANGER = '#DC2626';

const SESSION_KEY = 'lifeart_staff_session';

// ==========================================
// SCREEN
// ==========================================

export default function LoginScreen() {
  const {
    isDark,
    colors,
    toggleTheme,
  } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // CUSTOM POPUP

  const [popupVisible, setPopupVisible] = useState(false);
  const [popupType, setPopupType] = useState<'success' | 'error' | 'warning'>('error');
  const [popupTitle, setPopupTitle] = useState('');
  const [popupMessage, setPopupMessage] = useState('');

  // ========================================
  // DYNAMIC COLORS
  // ========================================

  const theme = {
    background: isDark ? '#000000' : '#F5F6FA',
    card: isDark ? '#111111' : '#FFFFFF',
    text: isDark ? '#FFFFFF' : '#171717',
    muted: isDark ? '#B3B3B3' : '#777777',
    border: isDark ? '#292929' : '#E5E7EB',
    input: isDark ? '#1A1A1A' : '#F1F2F6',
    inputText: isDark ? '#FFFFFF' : '#171717',
    toggleBg: isDark ? '#1A1A1A' : '#FFFFFF',
    toggleIcon: isDark ? YELLOW : YELLOW_DARK,
    primary: colors.primary,
    danger: DANGER,
    overlay: 'rgba(0,0,0,0.65)',
  };

  // ========================================
  // CUSTOM POPUP FUNCTION
  // ========================================

  const showPopup = (
    type: 'success' | 'error' | 'warning',
    title: string,
    message: string,
  ) => {
    setPopupType(type);
    setPopupTitle(title);
    setPopupMessage(message);
    setPopupVisible(true);
  };

  const closePopup = () => {
    setPopupVisible(false);
  };

  // ========================================
  // VALIDATION
  // ========================================

  const validate = () => {
    let valid = true;

    setEmailError('');
    setPasswordError('');

    if (!email.trim()) {
      setEmailError(
        'Veuillez saisir votre adresse e-mail.',
      );

      valid = false;
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setEmailError('Adresse e-mail invalide.');
      valid = false;
    }

    if (!password) {
      setPasswordError(
        'Veuillez saisir votre mot de passe.',
      );

      valid = false;
    }

    return valid;
  };

  // ========================================
  // LOGIN
  // ========================================

  const handleLogin = async () => {
    if (loading || !validate()) return;

    setLoading(true);

    try {
      const registered = await hasUsers();

      if (!registered) {
        showPopup(
          'warning',
          'Aucun compte',
          'Aucun administrateur n’est encore enregistré. Veuillez créer votre premier compte.',
        );

        return;
      }

      const user = await loginUser(
        email.trim(),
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

      router.replace('/(tabs)');
    } catch (error: any) {
      showPopup(
        'error',
        'Connexion impossible',
        error?.message || 'Une erreur est survenue. Veuillez réessayer.',
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // REGISTER
  // ========================================

  const goToRegister = () => {
    router.push('/register');
  };

  // ========================================
  // POPUP COLORS
  // ========================================

  const popupColors = {
    success: '#16A34A',
    error: '#DC2626',
    warning: '#D9A900',
  };

  const popupIcons = {
    success: 'checkmark-circle',
    error: 'close-circle',
    warning: 'alert-circle',
  } as const;

  // ========================================
  // RENDER
  // ========================================

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.background },
      ]}
    >
      <StatusBar
        barStyle={
          isDark ? 'light-content' : 'dark-content'
        }
        backgroundColor={theme.background}
      />

      {/* CUSTOM POPUP */}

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
            { backgroundColor: theme.overlay },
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

            {/* UNIQUE POPUP BUTTON */}

            <TouchableOpacity
              style={styles.popupButton}
              onPress={closePopup}
              activeOpacity={0.85}
            >
              <Text style={styles.popupButtonText}>
                Compris
              </Text>

              <Ionicons
                name="checkmark"
                size={19}
                color="#171717"
              />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* DARK / LIGHT TOGGLE */}

      <View style={styles.toggleWrapper}>
        <Pressable
          onPress={toggleTheme}
          style={[
            styles.toggleButton,
            {
              backgroundColor: theme.toggleBg,
              borderColor: theme.border,
            },
          ]}
          hitSlop={10}
        >
          <Ionicons
            name={
              isDark
                ? 'sunny-outline'
                : 'moon-outline'
            }
            size={21}
            color={theme.toggleIcon}
          />
        </Pressable>
      </View>

      {/* KEYBOARD */}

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

            {/* BRAND */}

            <View style={styles.brandContainer}>
              <View
                style={[
                  styles.logoBox,
                  {
                    borderColor: YELLOW,
                    backgroundColor: '#FFFFFF',
                  },
                ]}
              >
                <Image
                  source={require('../assets/logo.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>

              <Text
                style={[
                  styles.brandTitle,
                  { color: theme.text },
                ]}
              >
                LIFE'S ART
              </Text>

              <View
                style={[
                  styles.brandDivider,
                  { backgroundColor: YELLOW },
                ]}
              />
            </View>

            {/* LOGIN CARD */}

            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
            >
              {/* HEADING */}

              <View style={styles.headingContainer}>
                <Text
                  style={[
                    styles.title,
                    { color: YELLOW },
                  ]}
                >
                  Bienvenue !
                </Text>

                <Text
                  style={[
                    styles.subtitle,
                    { color: theme.muted },
                  ]}
                >
                  Connectez-vous à votre espace sécurisé.
                </Text>
              </View>

              {/* EMAIL */}

              <View style={styles.fieldContainer}>
                <Text
                  style={[
                    styles.label,
                    { color: theme.text },
                  ]}
                >
                  Adresse e-mail
                </Text>

                <View
                  style={[
                    styles.inputContainer,
                    {
                      backgroundColor: theme.input,
                      borderColor: emailError
                        ? theme.danger
                        : theme.border,
                    },
                  ]}
                >
                  <TextInput
                    style={[
                      styles.input,
                      { color: theme.inputText },
                    ]}
                    placeholder="Adresse e-mail"
                    placeholderTextColor={theme.muted}
                    value={email}
                    onChangeText={value => {
                      setEmail(value);
                      setEmailError('');
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!loading}
                    returnKeyType="next"
                  />
                </View>

                {!!emailError && (
                  <Text style={styles.errorText}>
                    {emailError}
                  </Text>
                )}
              </View>

              {/* PASSWORD */}

              <View style={styles.fieldContainer}>
                <Text
                  style={[
                    styles.label,
                    { color: theme.text },
                  ]}
                >
                  Mot de passe
                </Text>

                <View
                  style={[
                    styles.inputContainer,
                    {
                      backgroundColor: theme.input,
                      borderColor: passwordError
                        ? theme.danger
                        : theme.border,
                    },
                  ]}
                >
                  <TextInput
                    style={[
                      styles.input,
                      { color: theme.inputText },
                    ]}
                    placeholder="Votre mot de passe"
                    placeholderTextColor={theme.muted}
                    value={password}
                    onChangeText={value => {
                      setPassword(value);
                      setPasswordError('');
                    }}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!loading}
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                  />

                  <TouchableOpacity
                    onPress={() =>
                      setShowPassword(previous => !previous)
                    }
                    disabled={loading}
                    hitSlop={10}
                  >
                    <Ionicons
                      name={
                        showPassword
                          ? 'eye-off-outline'
                          : 'eye-outline'
                      }
                      size={22}
                      color={theme.muted}
                    />
                  </TouchableOpacity>
                </View>

                {!!passwordError && (
                  <Text style={styles.errorText}>
                    {passwordError}
                  </Text>
                )}
              </View>

              {/* LOGIN BUTTON */}

              <TouchableOpacity
                style={[
                  styles.loginButton,
                  {
                    backgroundColor: YELLOW,
                  },
                  loading && styles.disabledButton,
                ]}
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color="#171717" />
                ) : (
                  <View style={styles.loginButtonInner}>
                    <Text style={styles.loginButtonText}>
                      Se connecter
                    </Text>

                    <Ionicons
                      name="arrow-forward"
                      size={22}
                      color="#171717"
                    />
                  </View>
                )}
              </TouchableOpacity>

              {/* REGISTER */}

              <View style={styles.registerContainer}>
                <Text
                  style={[
                    styles.registerText,
                    { color: theme.muted },
                  ]}
                >
                  Vous n’avez pas de compte ?{' '}

                  <Text
                    style={styles.registerLink}
                    onPress={goToRegister}
                  >
                    S’inscrire
                  </Text>
                </Text>
              </View>
            </View>

            {/* BOTTOM DIVIDER */}

            <View
              style={[
                styles.bottomDivider,
                { backgroundColor: YELLOW },
              ]}
            />

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  container: {
    flex: 1,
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
    shadowColor: '#000',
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
    backgroundColor: YELLOW,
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

  // Dark / Light toggle

  toggleWrapper: {
    position: 'absolute',
    top: 45,
    right: 20,
    zIndex: 20,
  },

  toggleButton: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: {
      width: 0,
      height: 2,
    },
  },

  // Scroll

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 20,
  },

  content: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },

  // Brand

  brandContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },

  logoBox: {
    width: 72,
    height: 72,
    borderRadius: 100,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 18,
    elevation: 3,
    shadowColor: '#F4C542',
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
  },

  brandDivider: {
    width: 44,
    height: 3,
    borderRadius: 3,
    marginTop: 14,
  },

  // Card

  card: {
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    elevation: 4,
    shadowColor: '#000',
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
    marginBottom: 6,
  },

  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
  },

  // Form

  fieldContainer: {
    marginBottom: 18,
  },

  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },

  inputContainer: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },

  input: {
    flex: 1,
    height: 52,
    fontSize: 14,
  },

  errorText: {
    fontSize: 12,
    color: DANGER,
    marginTop: 6,
  },

  // Login button

  loginButton: {
    minHeight: 56,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },

  loginButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },

  disabledButton: {
    opacity: 0.6,
  },

  loginButtonText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#171717',
  },

  // Register

  registerContainer: {
    alignItems: 'center',
    marginTop: 22,
  },

  registerText: {
    fontSize: 13.5,
  },

  registerLink: {
    color: YELLOW_DARK,
    fontWeight: '900',
  },

  // Bottom divider

  bottomDivider: {
    width: 44,
    height: 3,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 22,
  },
});
