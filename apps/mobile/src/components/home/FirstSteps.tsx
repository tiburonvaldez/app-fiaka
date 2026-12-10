import { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { EASE_OUT, PressScale, entryStyles } from '@/src/components/entry/EntryUI';

import { FirstStepsService, type FirstStepsProgress } from '@/src/services/firstSteps.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

type StepKey = 'saldo' | 'gasto' | 'presupuesto' | 'hogar';

const STEPS: { key: StepKey; title: string; sub: string; action: string }[] = [
  { key: 'saldo', title: 'Cargá cuánto tenés', sub: 'Así el total coincide con tu plata real.', action: 'Cargar' },
  { key: 'gasto', title: 'Cargá tu primer gasto', sub: 'También podés usar el + de abajo.', action: 'Cargar' },
  { key: 'presupuesto', title: 'Ponele un tope a algo', sub: 'Un presupuesto para súper, salidas o lo que sea.', action: 'Crear' },
  { key: 'hogar', title: 'Sumá a alguien a tu hogar', sub: 'Creá un hogar o unite con un código.', action: 'Invitar' },
];

const popIn = ZoomIn.duration(260).easing(EASE_OUT).reduceMotion(ReduceMotion.System);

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

  const nextKey = STEPS.find((st) => !progress[st.key])?.key;
  const hide = () => { FirstStepsService.hide(userId); setHidden(true); };

  return (
    <View style={[entryStyles.group, s.card, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: `0 12px 28px -16px ${colors.shadowSoft}` }]}>
      <View style={s.header}>
        <Text style={[s.title, { color: colors.textPrimary }]} accessibilityRole="header">Primeros pasos</Text>
        <Text style={[s.count, entryStyles.num, { color: colors.textSecondary }]}>{done} de {STEPS.length}</Text>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Ocultar primeros pasos">
          <Text style={[s.hideText, { color: colors.primary }]}>Ocultar</Text>
        </Pressable>
      </View>
      <View style={s.segs} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {STEPS.map((st) => (
          <View key={st.key} style={[s.seg, { backgroundColor: progress[st.key] ? colors.primary : colors.border }]} />
        ))}
      </View>

      {STEPS.map((st) => {
        const isDone = progress[st.key];
        const isNext = st.key === nextKey;
        return (
          <Pressable
            key={st.key}
            onPress={() => open(st.key)}
            disabled={isDone}
            style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: isDone, checked: isDone }}
          >
            <View
              style={[
                s.ind,
                isDone
                  ? { backgroundColor: colors.primary }
                  : { borderWidth: isNext ? 2 : 1.5, borderColor: isNext ? colors.primary : colors.border },
              ]}
            >
              {isDone && (
                <Animated.View entering={popIn}>
                  <Ionicons name="checkmark" size={15} color={colors.onBrand} />
                </Animated.View>
              )}
            </View>
            <View style={s.rowText}>
              <Text style={[s.rowTitle, { color: isDone ? colors.textSecondary : colors.textPrimary }, isDone && s.strike]}>{st.title}</Text>
              {isNext && <Text style={[s.rowSub, { color: colors.textSecondary }]}>{st.sub}</Text>}
            </View>
            {isNext && (
              <PressScale
                onPress={() => open(st.key)}
                scaleTo={0.96}
                style={[s.mini, { backgroundColor: colors.primary }]}
                accessibilityRole="button"
                accessibilityLabel={`${st.action}: ${st.title}`}
              >
                <Text style={[s.miniText, { color: colors.onBrand }]}>{st.action}</Text>
              </PressScale>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flex: 1, fontFamily: FontFamily.bold, fontSize: 17, letterSpacing: -0.3 },
  count: { fontFamily: FontFamily.medium, fontSize: 14 },
  hideText: { fontFamily: FontFamily.semiBold, fontSize: 14, marginLeft: 8 },
  segs: { flexDirection: 'row', gap: 4, marginTop: 12, marginBottom: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  ind: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: FontFamily.medium, fontSize: 15 },
  strike: { textDecorationLine: 'line-through' },
  rowSub: { fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 18 },
  mini: { height: 36, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  miniText: { fontFamily: FontFamily.semiBold, fontSize: 14 },
});
