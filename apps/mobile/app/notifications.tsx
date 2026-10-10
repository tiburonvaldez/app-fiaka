import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCurrency, parseYMD } from '@fiaka/shared';

import { BudgetService, type BudgetRow } from '@/src/services/budget.service';
import { RecurringService, type OccurrenceRow } from '@/src/services/recurring.service';
import { AccountsService } from '@/src/services/accounts.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, FontFamily } from '@/src/theme';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';

// Avisos de Fiaka calculados con los datos actuales (no hay una tabla de
// notificaciones todavía): presupuestos al 80%/100%, recurrentes pendientes
// de confirmar y tarjetas que vencen en los próximos 7 días. Respeta las
// preferencias de Perfil → Notificaciones.

type Tone = 'error' | 'warning' | 'info';
type Item = {
  key: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tone: Tone;
  title: string;
  body: string;
  route: string;
};

const CARD_DUE_DAYS = 7;

function daysUntil(ymd: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseYMD(ymd).getTime() - today.getTime()) / 86400000);
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    const prefs = user.notificaciones_config;
    const hhId = currentHousehold?.id ?? null;
    const money = (n: number) => formatCurrency(n, 'ARS');

    try {
      const [ownBudgets, hhBudgets, balances] = await Promise.all([
        BudgetService.getForUser(user.id).catch(() => [] as BudgetRow[]),
        hhId ? BudgetService.getForHousehold(hhId).catch(() => [] as BudgetRow[]) : Promise.resolve([] as BudgetRow[]),
        AccountsService.getBalances().catch(() => []),
      ]);

      // Recurrentes: generar las del período (igual que Inicio) y leer pendientes.
      const pending: OccurrenceRow[] = [];
      if (prefs?.egresos_recurrentes !== false) {
        for (const [u, h] of [[user.id, null], [null, hhId]] as const) {
          if (!u && !h) continue;
          try {
            await RecurringService.ensureOccurrencesForCurrentPeriod(u, h);
            pending.push(...(await RecurringService.getPendingOccurrences(u, h)));
          } catch { /* un plus: si falla, no bloquea el resto */ }
        }
      }

      const next: Item[] = [];

      for (const b of [...ownBudgets, ...hhBudgets]) {
        const where = b.household_id ? ' (hogar)' : '';
        if (b.porcentaje >= 100 && prefs?.presupuesto_100 !== false) {
          next.push({
            key: `b100-${b.id}`, icon: 'alert-circle-outline', tone: 'error',
            title: `Te pasaste del presupuesto de ${b.category.nombre}${where}`,
            body: `Gastaste ${money(b.gastado)} de ${money(b.monto_limite)} este mes.`,
            route: '/(tabs)/presupuestos',
          });
        } else if (b.porcentaje >= 80 && prefs?.presupuesto_80 !== false) {
          next.push({
            key: `b80-${b.id}`, icon: 'warning-outline', tone: 'warning',
            title: `Cerca del límite en ${b.category.nombre}${where}`,
            body: `Llevás el ${b.porcentaje}%: ${money(b.gastado)} de ${money(b.monto_limite)}.`,
            route: '/(tabs)/presupuestos',
          });
        }
      }

      for (const o of pending) {
        const label = o.template.descripcion ?? o.template.categories?.nombre ?? 'Recurrente';
        next.push({
          key: `rec-${o.id}`, icon: 'repeat-outline', tone: 'info',
          title: `Pendiente de confirmar: ${label}`,
          body: `${money(Number(o.template.monto))} · día ${o.template.dia_del_mes}. Confirmalo desde Inicio.`,
          route: '/(tabs)',
        });
      }

      for (const c of balances) {
        if (c.tipo !== 'credito' || !c.proximo_vencimiento || !(c.a_pagar_proximo && c.a_pagar_proximo > 0)) continue;
        const d = daysUntil(c.proximo_vencimiento);
        if (d < 0 || d > CARD_DUE_DAYS) continue;
        next.push({
          key: `card-${c.payment_method_id}`, icon: 'card-outline', tone: d <= 2 ? 'warning' : 'info',
          title: `Vence ${c.nombre} ${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}`,
          body: `A pagar: ${money(c.a_pagar_proximo)}.`,
          route: `/cards/${c.payment_method_id}`,
        });
      }

      const order: Record<Tone, number> = { error: 0, warning: 1, info: 2 };
      setItems(next.sort((a, b) => order[a.tone] - order[b.tone]));
    } finally {
      setIsLoading(false);
    }
  }, [user, currentHousehold]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const s = styles(colors);
  const toneColor = (t: Tone) => (t === 'error' ? colors.error : t === 'warning' ? colors.warning : colors.primary);
  const toneBg = (t: Tone) => (t === 'error' ? colors.errorLight : t === 'warning' ? colors.warningLight : colors.primaryLight);

  return (
    <View style={[s.container, { paddingTop: insets.top + 48 }]}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Notificaciones</Text>
        <View style={s.backBtn} />
      </View>
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      {isLoading ? (
        <ScreenLoader />
      ) : items.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="notifications-outline" size={36} color={colors.textTertiary} />
          <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>Todo en orden</Text>
          <Text style={[s.emptyText, { color: colors.textSecondary }]}>
            Acá aparecen los presupuestos que se acercan al límite, las recurrentes por confirmar y las tarjetas por vencer.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
          {items.map((it) => (
            <Pressable
              key={it.key}
              onPress={() => router.push(it.route as Parameters<typeof router.push>[0])}
              style={({ pressed }) => [s.row, { borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
            >
              <View style={[s.icon, { backgroundColor: toneBg(it.tone) }]}>
                <Ionicons name={it.icon} size={18} color={toneColor(it.tone)} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.title, { color: colors.textPrimary }]}>{it.title}</Text>
                <Text style={[s.body, { color: colors.textSecondary }]}>{it.body}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    // Ancho fijo suficiente para "Volver" en una línea; el spacer del otro
    // extremo usa el mismo estilo para que el título quede realmente centrado.
    backBtn: { width: 90 },
    hairline: { height: 0.5 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, paddingVertical: 14, borderBottomWidth: 0.5 },
    icon: { width: 36, height: 36, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 15, fontFamily: FontFamily.semiBold },
    body: { fontSize: 13, fontFamily: FontFamily.regular, lineHeight: 18 },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 40,
      paddingBottom: 80,
    },
    emptyTitle: { fontSize: 15, fontFamily: FontFamily.semiBold },
    emptyText: { fontSize: 13, fontFamily: FontFamily.regular, textAlign: 'center', lineHeight: 19 },
  });
