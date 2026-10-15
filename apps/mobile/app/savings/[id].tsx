import { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';

import { GoalService, type GoalContribution, type GoalRow } from '@/src/services/goal.service';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

// Detalle de un objetivo (meta con monto): lo ahorrado, el progreso y cada
// movimiento: aportes (gastos) y ajustes ("¿cuánto ya tenés?").
// Los ahorros están bloqueados mientras se rehacen (2026-10-15): no se llega acá.

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function dateLabel(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return `${d} de ${MONTHS[m - 1]} ${y}`;
}

export default function SavingsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();

  const [goal, setGoal] = useState<GoalRow | null>(null);
  const [items, setItems] = useState<GoalContribution[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user || !id) return;
    try {
      const [g, contributions] = await Promise.all([
        GoalService.getById(id),
        GoalService.getContributions(id, user.id),
      ]);
      setGoal(g);
      setItems(contributions);
    } catch {
      notifyError('No se pudo cargar el ahorro');
    } finally {
      setIsLoading(false);
    }
  }, [user, id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const s = styles(colors);
  if (isLoading) return <View style={s.root}><ScreenLoader /></View>;

  const isSaving = !!goal?.es_ahorro;
  const total = goal?.ahorrado ?? 0;
  const accent = goal?.color ?? colors.primary;
  const pct = goal ? Math.min(goal.porcentaje, 100) : 0;
  const falta = goal ? Math.max(goal.monto_objetivo - goal.ahorrado, 0) : 0;
  const isHousehold = !!goal?.household_id;

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} style={s.headerSide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>{isSaving ? 'Ahorro' : 'Objetivo'}</Text>
        <View style={s.headerSide} />
      </View>
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}>
        <View style={s.hero}>
          <View style={s.identity}>
            <View style={[s.icon, { backgroundColor: isSaving ? colors.primaryLight : accent + '25' }]}>
              {isSaving
                ? <Ionicons name="wallet-outline" size={20} color={colors.primary} />
                : <Ionicons name={resolveCategoryIcon(goal?.icono ?? 'flag-outline')} size={20} color={iconContrastColor(accent)} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.name, { color: colors.textPrimary }]} numberOfLines={1}>{goal?.nombre}</Text>
              <Text style={[s.sub, { color: colors.textSecondary }]} numberOfLines={2}>
                {isSaving
                  ? 'Plata guardada: no resta de tus cuentas'
                  : goal?.fecha_objetivo ? `Meta para el ${dateLabel(goal.fecha_objetivo)}` : isHousehold ? 'Objetivo del hogar' : 'Objetivo personal'}
              </Text>
            </View>
          </View>

          <Text style={[s.overline, { color: colors.textTertiary }]}>AHORRADO</Text>
          <Text style={[s.amount, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(total, 'ARS')}
          </Text>

          {goal && !isSaving && (
            <>
              <View style={[s.track, { backgroundColor: colors.border }]}>
                <View style={[s.fill, { width: `${pct}%`, backgroundColor: colors.income }]} />
              </View>
              <View style={s.metaRow}>
                <Text style={[s.meta, { color: colors.textSecondary }]}>{pct}% de {formatCurrency(goal.monto_objetivo, 'ARS')}</Text>
                <Text style={[s.meta, { color: colors.textSecondary }]}>{falta > 0 ? `Faltan ${formatCurrency(falta, 'ARS')}` : '¡Meta cumplida!'}</Text>
              </View>
            </>
          )}
        </View>
        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        <Text style={[s.overline, s.listTitle, { color: colors.textTertiary }]}>
          MOVIMIENTOS · {items.length}
        </Text>

        {items.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="wallet-outline" size={28} color={colors.textTertiary} />
            <Text style={[s.emptyText, { color: colors.textSecondary }]}>Todavía no hay movimientos</Text>
          </View>
        ) : (
          items.map((r) => r.kind === 'ajuste' ? (
            // Un ajuste no es un movimiento: no abre nada, solo muestra el cambio.
            <View key={r.id} style={[s.row, { borderBottomColor: colors.border }]}>
              <View style={s.info}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>{r.descripcion ?? 'Ajuste'}</Text>
                <Text style={[s.rowSub, { color: colors.subText }]} numberOfLines={1}>
                  {dateLabel(r.fecha)} · no es gasto
                </Text>
              </View>
              <Text style={[s.rowAmount, { color: r.monto < 0 ? colors.expense : colors.income }]}>
                {r.monto < 0 ? '−' : '+'}{formatCurrency(Math.abs(r.monto), 'ARS')}
              </Text>
            </View>
          ) : (
            <Pressable
              key={r.id}
              onPress={() => router.push(`/transaction/${r.id}` as Parameters<typeof router.push>[0])}
              style={({ pressed }) => [s.row, { borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
            >
              <View style={s.info}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>{r.descripcion ?? 'Aporte'}</Text>
                <Text style={[s.rowSub, { color: colors.subText }]} numberOfLines={1}>
                  {[dateLabel(r.fecha), r.metodo, isHousehold && r.persona ? (r.esMio ? 'vos' : r.persona) : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={[s.rowAmount, { color: colors.income }]}>{formatCurrency(r.monto, 'ARS')}</Text>
            </Pressable>
          ))
        )}
      </ScrollView>

      <View style={[s.footer, s.footerRow, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: 16 + insets.bottom }]}>
        <Pressable
          onPress={() => router.push(`/transaction/new?tipo=egreso&ahorro=1&objetivo=${id}` as Parameters<typeof router.push>[0])}
          style={({ pressed }) => [s.cta, { flex: 1, backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="arrow-down-circle-outline" size={18} color="#FFFFFF" />
          <Text style={s.ctaLabel}>Aportar</Text>
        </Pressable>
      </View>

    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14 },
    headerSide: { width: 90 },
    hairline: { height: 0.5 },

    hero: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 22 },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
    icon: { width: 40, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
    name: { fontSize: 17, fontFamily: FontFamily.semiBold },
    sub: { fontSize: 13, fontFamily: FontFamily.regular, marginTop: 1 },
    overline: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
    amount: { fontSize: 34, fontFamily: FontFamily.bold, letterSpacing: -0.8, marginTop: 4 },
    track: { height: 6, borderRadius: 3, marginTop: 16, overflow: 'hidden' },
    fill: { height: 6, borderRadius: 3 },
    metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
    meta: { fontSize: 13, fontFamily: FontFamily.medium },

    listTitle: { paddingHorizontal: 20, marginTop: 22, marginBottom: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, paddingVertical: 13, borderBottomWidth: 0.5 },
    info: { flex: 1, gap: 2 },
    rowTitle: { fontSize: 15, fontFamily: FontFamily.medium },
    rowSub: { fontSize: 12, fontFamily: FontFamily.regular },
    rowAmount: { fontSize: 15, fontFamily: FontFamily.semiBold },
    empty: { alignItems: 'center', gap: 8, paddingVertical: 48 },
    emptyText: { fontSize: 14, fontFamily: FontFamily.regular },

    footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 0.5 },
    cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, borderRadius: 4 },
    footerRow: { flexDirection: 'row', gap: 10 },
    ctaLabel: { color: '#FFFFFF', fontSize: 16, fontFamily: FontFamily.semiBold },
  });
