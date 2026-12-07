import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCurrency, formatWeekLabel, parseYMD } from '@fiaka/shared';

import { WeeklyReportService } from '@/src/services/weeklyReport.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Typography } from '@/src/theme';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';

// Semanas cerradas con movimientos (propios o del hogar), agrupadas por mes.
// Cada una abre su informe, calculado en vivo.

type Week = { weekStart: string; egresos: number; count: number };

export default function WeeklyReportHistoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const [weeks, setWeeks] = useState<Week[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setError(false);
      setWeeks(await WeeklyReportService.getHistory(user.id, currentHousehold?.id ?? null));
    } catch {
      setError(true);
    }
  }, [user, currentHousehold]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const s = styles(colors);

  return (
    <View style={[s.container, { paddingTop: insets.top + 48 }]}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Semanas anteriores</Text>
        <View style={s.backBtn} />
      </View>
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      {error ? (
        <View style={s.empty}>
          <Ionicons name="cloud-offline-outline" size={34} color={colors.textTertiary} />
          <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>No se pudo cargar la lista</Text>
          <Pressable onPress={load} hitSlop={8}>
            <Text style={[s.link, { color: colors.primary }]}>Reintentar</Text>
          </Pressable>
        </View>
      ) : !weeks ? (
        <ScreenLoader />
      ) : weeks.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="calendar-clear-outline" size={34} color={colors.textTertiary} />
          <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>Todavía no hay semanas cerradas</Text>
          <Text style={[s.emptyText, { color: colors.textSecondary }]}>Cada lunes aparece acá el informe de la semana anterior.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
          {withMonthHeaders(weeks).map((it) => typeof it === 'string' ? (
            <Text key={it} style={[s.month, { color: colors.textTertiary }]}>{it}</Text>
          ) : (
            <Pressable
              key={it.weekStart}
              onPress={() => router.push({ pathname: '/weekly-report', params: { week: it.weekStart } })}
              style={({ pressed }) => [s.row, { borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.title, { color: colors.textPrimary }]}>{capitalize(formatWeekLabel(it.weekStart))}</Text>
                <Text style={[s.sub, { color: colors.textSecondary }]}>
                  {it.count} {it.count === 1 ? 'movimiento' : 'movimientos'}
                </Text>
              </View>
              {it.egresos > 0 && (
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text style={[s.amount, { color: colors.textPrimary }]}>{formatCurrency(it.egresos, 'ARS')}</Text>
                  <Text style={[s.sub, { color: colors.textTertiary }]}>tus gastos</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const MONTHS = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Intercala "DICIEMBRE 2026" cada vez que cambia el mes del domingo de cierre. */
function withMonthHeaders(weeks: Week[]): (Week | string)[] {
  const out: (Week | string)[] = [];
  let last = '';
  for (const w of weeks) {
    const end = parseYMD(w.weekStart);
    end.setDate(end.getDate() + 6);
    const label = `${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
    if (label !== last) out.push(label);
    last = label;
    out.push(w);
  }
  return out;
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 16 },
    backBtn: { width: 90 },
    hairline: { height: 0.5 },
    month: { fontSize: 11.5, fontFamily: FontFamily.semiBold, letterSpacing: 1.4, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 0.5 },
    title: { fontSize: 15, fontFamily: FontFamily.semiBold },
    sub: { fontSize: 12.5, fontFamily: FontFamily.regular },
    amount: { fontSize: 14, fontFamily: FontFamily.monoBold },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32 },
    emptyTitle: { fontSize: 16, fontFamily: FontFamily.semiBold, textAlign: 'center' },
    emptyText: { fontSize: 13.5, fontFamily: FontFamily.regular, textAlign: 'center', lineHeight: 19 },
    link: { fontSize: 14.5, fontFamily: FontFamily.semiBold },
  });
