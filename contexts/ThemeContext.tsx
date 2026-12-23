
/**
 * LIFE'S ART STAFF
 * THEME CONTEXT
 *
 * Light Mode : Jaune / Blanc
 * Dark Mode  : Jaune / Noir
 *
 * Dark mode background: #000000
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';

import {
  getSetting,
  setSetting,
} from '../database/queries/settings';

// =====================================================
// TYPES
// =====================================================

export type ThemeMode = 'light' | 'dark';

export type ThemeColors = {
  primary: string;
  primaryDark: string;
  background: string;
  card: string;
  surface: string;
  text: string;
  secondary: string;
  border: string;
  success: string;
  danger: string;
  warning: string;
  info: string;
  tabBar: string;
  tabInactive: string;
  input: string;
};

type ThemeContextType = {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  setIsDark: (value: boolean) => void;
  toggleTheme: () => void;
};

// =====================================================
// LIGHT COLORS
// =====================================================

const LIGHT_COLORS: ThemeColors = {
  primary: '#F4C542',
  primaryDark: '#D9A900',

  background: '#F7F8FA',
  card: '#FFFFFF',
  surface: '#F0F2F5',

  text: '#171923',
  secondary: '#737B8C',
  border: '#E9ECF1',

  success: '#16A36A',
  danger: '#E5484D',
  warning: '#E6A700',
  info: '#3978D6',

  tabBar: '#FFFFFF',
  tabInactive: '#9299A8',
  input: '#F7F8FA',
};

// =====================================================
// DARK COLORS — BLACK THEME
// =====================================================

const DARK_COLORS: ThemeColors = {
  primary: '#FBBF24',
  primaryDark: '#F4C542',

  // Fonds noirs
  background: '#000000',
  card: '#111111',
  surface: '#1A1A1A',

  // Textes
  text: '#FFFFFF',
  secondary: '#B3B3B3',

  // Bordures
  border: '#292929',

  // États
  success: '#45D49A',
  danger: '#FF7378',
  warning: '#FFD166',
  info: '#78A9FF',

  // Navigation et champs
  tabBar: '#000000',
  tabInactive: '#999999',
  input: '#111111',
};

// =====================================================
// CONTEXT
// =====================================================

const ThemeContext = createContext<ThemeContextType | undefined>(
  undefined
);

// =====================================================
// PROVIDER
// =====================================================

type ThemeProviderProps = {
  children: ReactNode;
};

export const ThemeProvider = ({
  children,
}: ThemeProviderProps) => {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [initialized, setInitialized] = useState(false);

  // ---------------------------------------------------
  // LOAD SAVED THEME
  // ---------------------------------------------------

  useEffect(() => {
    let mounted = true;

    const loadTheme = async () => {
      try {
        const savedTheme = await getSetting('theme_mode');

        if (!mounted) return;

        if (savedTheme === 'dark' || savedTheme === 'light') {
          setModeState(savedTheme);
        }
      } catch (error) {
        console.error('[THEME] Error loading theme:', error);
      } finally {
        if (mounted) {
          setInitialized(true);
        }
      }
    };

    loadTheme();

    return () => {
      mounted = false;
    };
  }, []);

  // ---------------------------------------------------
  // CHANGE THEME
  // ---------------------------------------------------

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);

    setSetting('theme_mode', newMode).catch((error) => {
      console.error('[THEME] Error saving theme:', error);
    });
  }, []);

  // ---------------------------------------------------
  // SET DARK MODE DIRECTLY
  // ---------------------------------------------------

  const setIsDark = useCallback((value: boolean) => {
    const newMode: ThemeMode = value ? 'dark' : 'light';

    setModeState(newMode);

    setSetting('theme_mode', newMode).catch((error) => {
      console.error('[THEME] Error saving theme:', error);
    });
  }, []);

  // ---------------------------------------------------
  // TOGGLE THEME
  // ---------------------------------------------------

  const toggleTheme = useCallback(() => {
    setModeState((previousMode) => {
      const newMode: ThemeMode =
        previousMode === 'dark' ? 'light' : 'dark';

      setSetting('theme_mode', newMode).catch((error) => {
        console.error('[THEME] Error saving theme:', error);
      });

      return newMode;
    });
  }, []);

  // ---------------------------------------------------
  // CURRENT THEME
  // ---------------------------------------------------

  const isDark = mode === 'dark';

  const colors = useMemo(() => {
    return isDark ? DARK_COLORS : LIGHT_COLORS;
  }, [isDark]);

  // ---------------------------------------------------
  // CONTEXT VALUE
  // ---------------------------------------------------

  const value = useMemo<ThemeContextType>(
    () => ({
      mode,
      isDark,
      colors,
      setMode,
      setIsDark,
      toggleTheme,
    }),
    [mode, isDark, colors, setMode, setIsDark, toggleTheme]
  );

  // Attendre le chargement du thème sauvegardé
  if (!initialized) {
    return null;
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

// =====================================================
// CUSTOM HOOK
// =====================================================

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      'useTheme must be used inside a ThemeProvider'
    );
  }

  return context;
};
