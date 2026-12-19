
/**
 * LIFE'S ART STAFF
 * ROOT LAYOUT
 *
 * SQLite + ML Kit Face Detection + Theme Provider
 * app/_layout.tsx
 */

import React, { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SQLite from 'expo-sqlite';

import {
  FaceDetectionProvider,
} from '@infinitered/react-native-mlkit-face-detection';

import {
  ThemeProvider,
} from '../contexts/ThemeContext';

// ======================================================
// SPLASH SCREEN
// ======================================================

SplashScreen.preventAutoHideAsync().catch(console.warn);

// ======================================================
// ROOT LAYOUT
// ======================================================

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);

  // ----------------------------------------------
  // INITIALIZE SQLITE DATABASE
  // ----------------------------------------------

  useEffect(() => {
    let mounted = true;

    const initializeDatabase = async () => {
      try {
        const db = await SQLite.openDatabaseAsync('lifesart.db');

        await db.execAsync(`
          PRAGMA journal_mode = WAL;

          CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          );
        `);

      } catch (error) {
        console.warn('DB INIT ERROR:', error);

      } finally {
        if (mounted) {
          setDbReady(true);
        }
      }
    };

    initializeDatabase();

    return () => {
      mounted = false;
    };
  }, []);

  // ----------------------------------------------
  // HIDE SPLASH SCREEN
  // ----------------------------------------------

  useEffect(() => {
    if (dbReady) {
      SplashScreen.hideAsync().catch(console.warn);
    }
  }, [dbReady]);

  // ----------------------------------------------
  // WAIT FOR DATABASE
  // ----------------------------------------------

  if (!dbReady) {
    return null;
  }

  // ----------------------------------------------
  // PROVIDERS + NAVIGATION
  // ----------------------------------------------

  return (
    <FaceDetectionProvider
      options={{
        performanceMode: 'accurate',
        landmarkMode: true,
        classificationMode: true,
        minFaceSize: 0.05,
        isTrackingEnabled: true,
      }}
    >
      <ThemeProvider>

        <StatusBar style="light" />

        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="login" />

          <Stack.Screen name="register" />

          <Stack.Screen name="(tabs)" />

          <Stack.Screen
            name="attendance/qrcode"
            options={{
              animation: 'none',
            }}
          />

          <Stack.Screen
            name="attendance/facial"
            options={{
              animation: 'none',
            }}
          />
        </Stack>

      </ThemeProvider>
    </FaceDetectionProvider>
  );
}
