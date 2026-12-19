/**
 * LIFE'S ART STAFF
 * DASHBOARD SCREEN
 *
 * ThemeContext — Light / Dark
 * Dark background: #000000
 *
 * Attendance:
 * - QR Code
 * - Facial Recognition
 */

import React, { useCallback, useMemo, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
  RefreshControl,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import {
  Ionicons,
  Feather,
  MaterialCommunityIcons,
} from '@expo/vector-icons';

import { useTheme } from '../../contexts/ThemeContext';

import { getActiveEmployees } from '../../database/employees';
import {
  getAttendanceByDate,
  getAttendanceStats,
  type AttendanceWithEmployee,
} from '../../database/attendance';

// ==========================================
// TYPES
// ==========================================

type DashboardColors = {
  bg: string;
  card: string;
  primary: string;
  primarySoft: string;
  text: string;
  sub: string;
  border: string;
  green: string;
  greenSoft: string;
  red: string;
  redSoft: string;
  surface: string;
};

type DashboardStats = {
  employees: number;
  presents: number;
  retards: number;
  absents: number;
  taux: number;
};

// ==========================================
// DATE
// ==========================================

const JOURS = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];

const MOIS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ==========================================
// STYLES — GOOGLE MATERIAL 3 INSPIRED
// ==========================================

const createStyles = (C: DashboardColors) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: C.bg,
    },

    scroll: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 124,
    },

    // HEADER
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 18,
      paddingHorizontal: 2,
    },

    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },

    logoBox: {
      width: 54,
      height: 54,
      borderRadius: 27,
      borderWidth: 1.5,
      borderColor: C.primary,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#FFFFFF',
      padding: 5,
      overflow: 'hidden',
    },

    logo: {
      width: '100%',
      height: '100%',
      borderRadius: 27,
    },

    hello: {
      color: C.sub,
      fontSize: 12.5,
      fontWeight: '500',
    },

    brand: {
      color: C.text,
      fontSize: 19,
      fontWeight: '700',
      letterSpacing: -0.3,
    },

    date: {
      color: C.sub,
      fontSize: 12,
      marginTop: 1,
      fontWeight: '500',
    },

    settingsBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // HERO
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 22,
      borderRadius: 28,
      marginBottom: 22,
      backgroundColor: C.primary,
      overflow: 'hidden',
    },

    heroGlow: {
      position: 'absolute',
      top: -64,
      right: -42,
      width: 220,
      height: 220,
      borderRadius: 110,
      backgroundColor: 'rgba(255,255,255,0.2)',
    },

    heroContent: {
      flex: 1,
      paddingRight: 12,
    },

    heroTagPill: {
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(0,0,0,0.10)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      marginBottom: 10,
    },

    heroTag: {
      fontSize: 10.5,
      fontWeight: '700',
      color: '#1A1A1A',
      letterSpacing: 0.9,
    },

    heroTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: '#1A1A1A',
      lineHeight: 28,
      letterSpacing: -0.3,
      marginBottom: 6,
    },

    heroSub: {
      fontSize: 13,
      color: '#1A1A1A',
      opacity: 0.82,
      lineHeight: 18,
      fontWeight: '500',
    },

    heroIcon: {
      width: 68,
      height: 68,
      borderRadius: 24,
      backgroundColor: 'rgba(0,0,0,0.10)',
      alignItems: 'center',
      justifyContent: 'center',
    },

    // SECTIONS
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
      marginTop: 6,
      paddingHorizontal: 2,
    },

    sectionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },

    bar: {
      width: 4,
      height: 18,
      backgroundColor: C.primary,
      borderRadius: 999,
    },

    sectionTitle: {
      fontSize: 16.5,
      fontWeight: '700',
      color: C.text,
      letterSpacing: -0.2,
    },

    sectionRight: {
      fontSize: 12.5,
      color: C.sub,
      fontWeight: '600',
    },

    // STATISTICS
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginBottom: 10,
    },

    card: {
      width: '48.6%',
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 16,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    iconBox: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },

    cardValue: {
      fontSize: 28,
      fontWeight: '700',
      color: C.text,
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.5,
    },

    cardTitle: {
      fontSize: 14.5,
      fontWeight: '600',
      color: C.text,
      marginTop: 2,
    },

    cardSub: {
      fontSize: 12,
      color: C.sub,
      marginTop: 2,
      fontWeight: '500',
    },

    // ACTIONS
    actionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 22,
      padding: 16,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    actionCardOutlined: {
      borderColor: C.primary,
    },

    actionIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },

    actionTextContainer: {
      flex: 1,
      marginLeft: 14,
    },

    actionTitle: {
      fontSize: 15.5,
      fontWeight: '600',
      color: C.text,
    },

    actionSub: {
      fontSize: 12.5,
      color: C.sub,
      marginTop: 2,
      fontWeight: '500',
    },

    // EMPTY ACTIVITIES
    emptyCard: {
      backgroundColor: C.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      paddingVertical: 34,
      paddingHorizontal: 20,
      marginBottom: 22,
    },

    emptyIcon: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },

    emptyTitle: {
      fontSize: 15.5,
      fontWeight: '700',
      color: C.text,
    },

    emptySub: {
      fontSize: 13,
      color: C.sub,
      marginTop: 4,
      textAlign: 'center',
    },

    // ACTIVITY ROW
    activityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.card,
      borderRadius: 18,
      padding: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: C.border,
      gap: 12,
    },

    activityName: {
      fontWeight: '600',
      fontSize: 14.5,
      color: C.text,
    },

    activityTime: {
      color: C.sub,
      fontSize: 12,
      marginTop: 2,
    },

    // FOOTER
    footer: {
      alignItems: 'center',
      marginTop: 8,
    },

    footerDot: {
      width: 36,
      height: 4,
      borderRadius: 999,
      backgroundColor: C.primary,
      marginBottom: 10,
    },

    footerText: {
      fontSize: 12,
      color: C.sub,
      fontWeight: '500',
    },
  });

// ==========================================
// STAT CARD
// ==========================================

function StatCard({
  icon,
  iconBg,
  value,
  title,
  sub,
  styles,
}: {
  icon: React.ReactNode;
  iconBg: string;
  value: number;
  title: string;
  sub: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.card}>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        {icon}
      </View>

      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSub}>{sub}</Text>
    </View>
  );
}

// ==========================================
// ACTION CARD
// ==========================================

function ActionCard({
  icon,
  title,
  subtitle,
  onPress,
  outlined,
  styles,
  primary,
  subColor,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
  outlined?: boolean;
  styles: ReturnType<typeof createStyles>;
  primary: string;
  subColor: string;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={[styles.actionCard, outlined && styles.actionCardOutlined]}
    >
      <View style={styles.actionIcon}>{icon}</View>

      <View style={styles.actionTextContainer}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSub}>{subtitle}</Text>
      </View>

      <Feather
        name="chevron-right"
        size={20}
        color={outlined ? primary : subColor}
      />
    </TouchableOpacity>
  );
}

// ==========================================
// DASHBOARD
// ==========================================

export default function Dashboard() {
  const router = useRouter();
  const { isDark, colors } = useTheme();

  const C = useMemo<DashboardColors>(
    () => ({
      bg: isDark ? '#000000' : '#F6F7F9',
      card: isDark ? '#111111' : '#FFFFFF',
      primary: colors.primary,
      primarySoft: isDark ? '#332B13' : '#FEF6DC',
      text: isDark ? '#FFFFFF' : '#101828',
      sub: isDark ? '#B3B3B3' : '#667085',
      border: isDark ? '#292929' : '#EAECF0',
      green: isDark ? '#45D49A' : '#12B76A',
      greenSoft: isDark ? '#123B2B' : '#D1FADF',
      red: isDark ? '#FF7378' : '#F04438',
      redSoft: isDark ? '#3A1717' : '#FEE4E2',
      surface: isDark ? '#1A1A1A' : '#F9FAFB',
    }),
    [isDark, colors],
  );

  const s = useMemo(() => createStyles(C), [C]);

  const today = new Date();
  const dateStr =
    `${JOURS[today.getDay()]} ` +
    `${today.getDate()} ` +
    `${MOIS[today.getMonth()]} ` +
    `${today.getFullYear()}`;

  const [stats, setStats] = useState<DashboardStats>({
    employees: 0,
    presents: 0,
    retards: 0,
    absents: 0,
    taux: 0,
  });

  const [activities, setActivities] = useState<AttendanceWithEmployee[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboardData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);

      const todayIso = getTodayIso();
      const [activeEmployees, todayRecords, dayStats] = await Promise.all([
        getActiveEmployees(),
        getAttendanceByDate(todayIso),
        getAttendanceStats(todayIso),
      ]);

      const totalEmployees = activeEmployees.length;
      const presentCount = todayRecords.filter(
        r => Boolean(r.check_in) || r.status === 'present' || r.status === 'late',
      ).length;
      const lateCount = Number(dayStats?.late ?? 0);
      const absentCount = Math.max(0, totalEmployees - presentCount);
      const taux =
        totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;

      setStats({
        employees: totalEmployees,
        presents: presentCount,
        retards: lateCount,
        absents: absentCount,
        taux,
      });

      setActivities(todayRecords.slice(0, 5));
    } catch (error) {
      console.error('[DASHBOARD] LOAD ERROR:', error);
    } finally {
      if (isRefresh) setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboardData(false);
    }, [loadDashboardData]),
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.bg}
      />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboardData(true)}
            tintColor={C.primary}
          />
        }
      >
        {/* HEADER */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <View style={s.logoBox}>
              <Image
                source={require('../../assets/logo.png')}
                style={s.logo}
                resizeMode="contain"
              />
            </View>

            <View>
              <Text style={s.hello}>Bonjour,</Text>
              <Text style={s.brand}>LIFE&apos;S ART</Text>
              <Text style={s.date}>{dateStr}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={s.settingsBtn}
            onPress={() => router.push('/(tabs)/settings')}
            activeOpacity={0.8}
            accessibilityLabel="Paramètres"
          >
            <Feather name="settings" size={20} color={C.primary} />
          </TouchableOpacity>
        </View>

        {/* HERO */}
        <View style={s.hero}>
          <View style={s.heroGlow} />

          <View style={s.heroContent}>
            <View style={s.heroTagPill}>
              <Text style={s.heroTag}>ESPACE PROFESSIONNEL</Text>
            </View>

            <Text style={s.heroTitle}>
              {'Gérez votre équipe\nen toute simplicité.'}
            </Text>

            <Text style={s.heroSub}>
              Suivez les présences et les activités de vos employés.
            </Text>
          </View>

          <View style={s.heroIcon}>
            <Ionicons name="people-outline" size={34} color="#1A1A1A" />
          </View>
        </View>

        {/* VUE D'ENSEMBLE */}
        <View style={s.sectionRow}>
          <View style={s.sectionLeft}>
            <View style={s.bar} />
            <Text style={s.sectionTitle}>Vue d&apos;ensemble</Text>
          </View>

          <Text style={s.sectionRight}>Aujourd&apos;hui</Text>
        </View>

        {/* STATISTICS */}
        <View style={s.grid}>
          <StatCard
            styles={s}
            icon={<Ionicons name="people" size={20} color={C.primary} />}
            iconBg={C.primarySoft}
            value={stats.employees}
            title="Employés"
            sub="Effectif actif"
          />

          <StatCard
            styles={s}
            icon={<Feather name="check-circle" size={20} color={C.green} />}
            iconBg={C.greenSoft}
            value={stats.presents}
            title="Présents"
            sub={`${stats.taux}% présence`}
          />

          <StatCard
            styles={s}
            icon={<Feather name="clock" size={20} color={C.red} />}
            iconBg={C.redSoft}
            value={stats.retards}
            title="En retard"
            sub="Arrivées tardives"
          />

          <StatCard
            styles={s}
            icon={<Feather name="x-circle" size={20} color={C.red} />}
            iconBg={C.redSoft}
            value={stats.absents}
            title="Absents"
            sub="Sans pointage"
          />
        </View>

        {/* ENREGISTRER UNE PRÉSENCE */}
        <View style={s.sectionRow}>
          <View style={s.sectionLeft}>
            <View style={s.bar} />
            <Text style={s.sectionTitle}>Enregistrer une présence</Text>
          </View>
        </View>

        {/* QR CODE */}
        <ActionCard
          styles={s}
          primary={C.primary}
          subColor={C.sub}
          icon={
            <MaterialCommunityIcons
              name="qrcode-scan"
              size={24}
              color={C.primary}
            />
          }
          title="Scanner QR Code"
          subtitle="Scanner le code personnel"
          onPress={() => router.push('/attendance/qrcode')}
        />

        {/* FACIAL RECOGNITION */}
        <ActionCard
          styles={s}
          primary={C.primary}
          subColor={C.sub}
          icon={
            <MaterialCommunityIcons
              name="face-recognition"
              size={24}
              color={C.primary}
            />
          }
          title="Reconnaissance faciale"
          subtitle="Identifier par le visage"
          outlined
          onPress={() => router.push('/attendance/facial')}
        />

        {/* ACTIVITÉS RÉCENTES */}
        <View style={s.sectionRow}>
          <View style={s.sectionLeft}>
            <View style={s.bar} />
            <Text style={s.sectionTitle}>Activités récentes</Text>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/history')}
            activeOpacity={0.7}
          >
            <Text style={[s.sectionRight, { color: C.primary, fontWeight: '700' }]}>
              Voir tout
            </Text>
          </TouchableOpacity>
        </View>

        {/* ACTIVITIES */}
        {activities.length === 0 ? (
          <View style={s.emptyCard}>
            <View style={s.emptyIcon}>
              <Feather name="clock" size={24} color={C.primary} />
            </View>

            <Text style={s.emptyTitle}>Aucune présence</Text>
            <Text style={s.emptySub}>Aucun pointage aujourd&apos;hui.</Text>
          </View>
        ) : (
          activities.map((a) => {
            const fullName = `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim() || 'Employé';
            const timeLabel = a.check_out
              ? `Entrée ${a.check_in ?? '--:--'} · Sortie ${a.check_out}`
              : `Entrée ${a.check_in ?? '--:--'}`;

            return (
              <View key={a.id} style={s.activityRow}>
                <View style={s.emptyIcon}>
                  <Feather name="clock" size={20} color={C.primary} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={s.activityName}>{fullName}</Text>
                  <Text style={s.activityTime}>{timeLabel}</Text>
                </View>
              </View>
            );
          })
        )}

        {/* FOOTER */}
        <View style={s.footer}>
          <View style={s.footerDot} />
          <Text style={s.footerText}>Life&apos;s Art · Gestion du personnel</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}