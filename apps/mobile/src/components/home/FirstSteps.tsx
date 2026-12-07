import { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { FirstStepsService, type FirstStepsProgress } from '@/src/services/firstSteps.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

type StepKey = 'saldo' | 'gasto' | 'presupuesto' | 'hogar';

const STEPS: { key: StepKey; title: string; sub: string }[] = [
  { key: 'saldo', title: 'Cargá cuánto tenés', sub: 'Así el Total coincide con tu plata real' },
  { key: 'gasto', title: 'Cargá tu primer gasto', sub: 'Con el + de abajo' },
  { key: 'presupuesto', title: 'Ponele un tope a algo', sub: 'Un presupuesto para súper, salidas o lo que sea' },
  { key: 'hogar', title: 'Compartí gastos con alguien', sub: 'Creá un hogar o unite con un código' },
];

/**
 * Lista de "Primeros pasos" del Inicio. Se tacha sola con los datos reales y
 * desaparece para siempre cuando se completa o el usuario la oculta.
 */
export function FirstSteps() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const [progress, setProgress] = useState<FirstStepsProgress | null>(null);
  const [hidden, setHidden] = useState(true);

  const userId = user?.id;
  const householdId = currentHousehold?.id ?? null;

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let alive = true;
    (async () => {
      if (await FirstStepsService.isHidden(userId)) return;
      const p = await FirstStepsService.getProgress(userId, householdId);
      if (!alive) return;
      if (p.saldo && p.gasto && p.presupuesto && p.hogar) {
        FirstStepsService.hide(userId);
        setHidden(true);
        return;
      }
      setProgress(p);
      setHidden(false);
    })().catch(() => { /* sin datos no se muestra: no bloquea el Inicio */ });
    return () => { alive = false; };
  }, [userId, householdId]));

  if (hidden || !progress || !userId) return null;

  const done = STEPS.filter((st) => progress[st.key]).length;

  function open(key: StepKey) {
    if (!progress) return;
    if (key === 'saldo') {
      router.push(progress.cashAccountId ? `/accounts/${progress.cashAccountId}` : '/payment-methods');
    } else if (key === 'gasto') {
      router.push('/transaction/new');
    } else if (key === 'presupuesto') {
      router.push('/(tabs)/presupuestos');
    } else {
      router.push('/(tabs)/hogar');
    }
  }

  return (
    <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={s.header}>
        <Text style={[s.title, { color: colors.textPrimary }]}>Primeros pasos</Text>
        <Text style={[s.count, { color: colors.textSecondary }]}>{done} de {STEPS.length}</Text>
      </View>
      <View style={[s.track, { backgroundColor: colors.surfaceElevated }]}>
        <View style={[s.fill, { backgroundColor: colors.primary, width: `${(done / STEPS.length) * 100}%` }]} />
      </View>

      {STEPS.map((st) => {
        const isDone = progress[st.key];
        return (
          <Pressable
            key={st.key}
            onPress={() => open(st.key)}
            disabled={isDone}
            style={({ pressed }) => [s.row, { borderTopColor: colors.border }, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: isDone, checked: isDone }}
          >
            <View style={[s.circle, isDone ? { backgroundColor: colors.primary } : { borderWidth: 1.5, borderColor: colors.border }]}>
              {isDone && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[s.rowTitle, { color: isDone ? colors.textSecondary : colors.textPrimary }, isDone && s.strike]}>{st.title}</Text>
              {!isDone && <Text style={[s.rowSub, { color: colors.textSecondary }]}>{st.sub}</Text>}
            </View>
            {!isDone && <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}
          </Pressable>
        );
      })}

      <Pressable
        onPress={() => { FirstStepsService.hide(userId); setHidden(true); }}
        style={[s.hide, { borderTopColor: colors.border }]}
        hitSlop={6}
        accessibilityRole="button"
      >
        <Text style={[s.hideText, { color: colors.textSecondary }]}>Ocultar</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  title: { fontFamily: FontFamily.bold, fontSize: 16 },
  count: { fontFamily: FontFamily.mono, fontSize: 13 },
  track: { height: 4, borderRadius: 2, marginHorizontal: 16, marginBottom: 6, overflow: 'hidden' },
  fill: { height: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 0.5 },
  circle: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: FontFamily.medium, fontSize: 15 },
  strike: { textDecorationLine: 'line-through' },
  rowSub: { fontFamily: FontFamily.regular, fontSize: 12.5 },
  hide: { alignItems: 'center', paddingVertical: 12, borderTopWidth: 0.5 },
  hideText: { fontFamily: FontFamily.medium, fontSize: 13.5 },
});
