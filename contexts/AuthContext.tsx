
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';

import * as SecureStore from 'expo-secure-store';

import { router } from 'expo-router';

// ======================================================
// AUTH CONFIG
// ======================================================

export const SESSION_KEY = '@lifeart_staff_session';

// ======================================================
// USER TYPE
// ======================================================

export type AuthUser = {
  id: number;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role: 'admin' | 'manager' | 'staff';
};

// ======================================================
// CONTEXT TYPE
// ======================================================

type AuthContextType = {
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (user: AuthUser) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: AuthUser) => Promise<void>;
  refreshSession: () => Promise<void>;
};

// ======================================================
// CONTEXT
// ======================================================

const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);

// ======================================================
// PROVIDER
// ======================================================

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // ----------------------------------------------
  // LOAD SESSION
  // ----------------------------------------------

  const refreshSession = useCallback(async () => {
    try {
      const session = await SecureStore.getItemAsync(SESSION_KEY);

      if (!session) {
        setUser(null);
        return;
      }

      const parsedUser = JSON.parse(session) as AuthUser;

      if (
        !parsedUser ||
        typeof parsedUser.id !== 'number' ||
        !parsedUser.role
      ) {
        await SecureStore.deleteItemAsync(SESSION_KEY);
        setUser(null);
        return;
      }

      setUser(parsedUser);
    } catch (error) {
      console.error('RESTORE SESSION ERROR:', error);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      try {
        await refreshSession();
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    initialize();

    return () => {
      mounted = false;
    };
  }, [refreshSession]);

  // ----------------------------------------------
  // LOGIN
  // ----------------------------------------------

  const login = useCallback(async (userData: AuthUser) => {
    if (!userData || typeof userData.id !== 'number') {
      throw new Error('Utilisateur invalide.');
    }

    await SecureStore.setItemAsync(
      SESSION_KEY,
      JSON.stringify(userData),
    );

    setUser(userData);
  }, []);

  // ----------------------------------------------
  // LOGOUT
  // ----------------------------------------------

  const logout = useCallback(async () => {
    try {
      await SecureStore.deleteItemAsync(SESSION_KEY);

      setUser(null);

      router.replace('/login');
    } catch (error) {
      console.error('LOGOUT ERROR:', error);
      throw error;
    }
  }, []);

  // ----------------------------------------------
  // UPDATE USER
  // ----------------------------------------------

  const updateUser = useCallback(async (userData: AuthUser) => {
    await SecureStore.setItemAsync(
      SESSION_KEY,
      JSON.stringify(userData),
    );

    setUser(userData);
  }, []);

  // ----------------------------------------------
  // CONTEXT VALUE
  // ----------------------------------------------

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: user !== null,
      login,
      logout,
      updateUser,
      refreshSession,
    }),
    [
      user,
      loading,
      login,
      logout,
      updateUser,
      refreshSession,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ======================================================
// HOOK
// ======================================================

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used inside AuthProvider',
    );
  }

  return context;
}
