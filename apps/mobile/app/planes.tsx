import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GRATIS_LIMITS, PLANS, recommendPlan, type PaidPlanId, type PlanId } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { PF, PW } from '@/src/components/plans/paywallTheme';
import {
  ComparePage,
  HouseholdPage,
  IntroPage,
  PAGE_CASA,
  PAGE_COMPARAR,
  PAGE_COUNT,
  PAGE_PRUEBA,
  pageOfPlan,
  planOfPage,
  PlanPage,
  TrialPage,
} from '@/src/components/plans/PlanPages';
import { useHaptics } from '@/src/hooks/useHaptics';
import { setPlan, usePlan, type PlanReason } from '@/src/hooks/usePlan';
import { PlanService } from '@/src/services/plan.service';
import { useHouseholdStore } from '@/src/stores/household.store';
import { Shadow } from '@/src/theme';
import { notifyError, notifyInfo, notifySuccess } from '@/src/utils/notify';

const REASONS: Record<PlanReason, string> = {
  movimientos_mes: `Llegaste a los ${GRATIS_LIMITS.movimientos_mes} movimientos de este mes. Con cualquier plan anotás sin tope.`,
  gastos_fijos: `En Gratis podés tener ${GRATIS_LIMITS.gastos_fijos} gastos fijos. Con un plan, todos los que quieras.`,
  topes: `En Gratis podés tener ${GRATIS_LIMITS.topes} tope. Con un plan, uno por cada categoría.`,
  historial_meses: `En Gratis ves los últimos ${GRATIS_LIMITS.historial_meses} meses. Lo anterior sigue guardado: con un plan lo ves todo.`,
  personas: 'Tu hogar ya tiene todas las personas que entran en tu plan. Pareja es para 2 y Familia para hasta 5.',
  informes: 'Los informes vienen con Premium, Pareja y Familia.',
  ia: 'La búsqueda con IA viene con Premium, Pareja y Familia.',
  hogar: 'Compartir los gastos de la casa viene con Pareja y Familia.',
};

const clampPage = (n: number) => Math.min(PAGE_COUNT - 1, Math.max(0, Math.floor(n) || 0));
const initialsOf = (name?: string | null) => (name ?? '').trim().slice(0, 1).toUpperCase();

function Dot({ index, page, onPress }: { index: number; page: number; onPress: () => void }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(index === page ? 26 : 8, { duration: 220 }),
    opacity: withTiming(index === page ? 1 : index < page ? 0.6 : 0.28, { duration: 220 }),
  }));
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={`Página ${index + 1} de ${PAGE_COUNT}`}
      accessibilityState={{ selected: index === page }}
    >
      <Animated.View style={[s.dot, style]} />
    </Pressable>
  );
}

export default function PlanesScreen() {
  const params = useLocalSearchParams<{ pagina?: string; motivo?: string }>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();
  const scrollRef = useRef<ScrollView>(null);
  const members = useHouseholdStore((st) => st.members);
  const { plan } = usePlan();

  const [page, setPage] = useState(() => clampPage(Number(params.pagina)));
  const [personas, setPersonas] = useState(() => Math.min(5, Math.max(1, members.length || 1)));
  const rec = recommendPlan(personas);
  const [selected, setSelected] = useState<PlanId>(rec);
  const [busy, setBusy] = useState(false);

  const reason = params.motivo && params.motivo in REASONS ? REASONS[params.motivo as PlanReason] : null;
  const initials = useMemo(() => members.map((m) => initialsOf(m.user?.nombre)), [members]);

  // La prueba se ofrece si nunca se usó, o para cambiar de plan mientras dura.
  const trialOpen = !plan || !plan.pruebaUsada || plan.enPrueba;

  function goTo(p: number) {
    const next = clampPage(p);
    haptics.light();
    setPage(next);
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
  }

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  async function choose(id: PaidPlanId) {
    if (busy) return;
    const nombre = PLANS[id].nombre;
    if (!trialOpen) {
      await PlanService.subscribe(id, 'mensual');
      notifyInfo(`Muy pronto vas a poder pagar ${nombre} desde fiaka. No se cobró nada.`);
      return;
    }
    setBusy(true);
    try {
      const wasTrial = plan?.enPrueba;
      const result = await PlanService.startTrial(id);
      setPlan(result);
      haptics.success();
      notifySuccess(wasTrial ? `Ahora probás ${nombre}.` : `Listo: tenés ${nombre} gratis por 14 días.`);
      close();
    } catch (e) {
      const msg = e && typeof e === 'object' && 'message' in e ? String(e.message) : '';
      if (msg.includes('trial_used')) notifyInfo('Ya usaste tu prueba gratis.');
      else notifyError('No pudimos empezar la prueba. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  const verb = (id: PaidPlanId) => `${trialOpen ? 'Probar' : 'Elegir'} ${PLANS[id].nombre}`;
  const paidOrNull = (id: PlanId | null): PaidPlanId | null => (id && id !== 'gratis' ? id : null);

  const cta = ((): { label: string; run: () => void } => {
    if (page === 0) return { label: 'Ver los planes', run: () => goTo(PAGE_CASA) };
    if (page === PAGE_CASA) return { label: `Ver ${PLANS[rec].nombre}`, run: () => goTo(pageOfPlan(rec)) };
    if (page === PAGE_PRUEBA) {
      const target = paidOrNull(selected) ?? rec;
      return { label: trialOpen ? 'Empezar mi prueba' : verb(target), run: () => choose(target) };
    }
    const id = page === PAGE_COMPARAR ? selected : planOfPage(page);
    const paid = paidOrNull(id);
    return paid ? { label: verb(paid), run: () => choose(paid) } : { label: 'Seguir con Gratis', run: close };
  })();

  return (
    <LinearGradient colors={PW.gradient} style={s.root}>
      <View style={[s.top, { paddingTop: insets.top + 12 }]}>
        <View style={s.dots}>
          {Array.from({ length: PAGE_COUNT }, (_, i) => (
            <Dot key={i} index={i} page={page} onPress={() => goTo(i)} />
          ))}
        </View>
        <Pressable onPress={close} style={s.close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cerrar">
          <Ionicons name="close" size={22} color={PW.white} />
        </Pressable>
      </View>

      {reason && (
        <View style={s.reason}>
          <Ionicons name="information-circle-outline" size={20} color={PW.green} />
          <Text style={s.reasonText}>{reason}</Text>
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: page * width, y: 0 }}
        onMomentumScrollEnd={(e) => setPage(clampPage(Math.round(e.nativeEvent.contentOffset.x / width)))}
        style={s.pager}
      >
        {Array.from({ length: PAGE_COUNT }, (_, i) => {
          const planId = planOfPage(i);
          return (
            <ScrollView
              key={i}
              style={{ width }}
              contentContainerStyle={[s.page, { paddingBottom: insets.bottom + 100 }]}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              {i === 0 && <IntroPage />}
              {i === PAGE_CASA && (
                <HouseholdPage
                  personas={personas}
                  onChange={(n) => { haptics.light(); setPersonas(n); setSelected(recommendPlan(n)); }}
                  initials={initials}
                  onOpenPlan={(id) => goTo(pageOfPlan(id))}
                />
              )}
              {planId && <PlanPage plan={planId} />}
              {i === PAGE_COMPARAR && <ComparePage selected={selected} onSelect={(id) => { haptics.light(); setSelected(id); }} />}
              {i === PAGE_PRUEBA && <TrialPage />}
            </ScrollView>
          );
        })}
      </ScrollView>

      {/* Un solo bloque: [<] | CTA | [>] */}
      <View style={[s.barWrap, { bottom: insets.bottom + 14 }]}>
        <View style={s.bar}>
          {page > 0 && (
            <>
              <Pressable onPress={() => goTo(page - 1)} style={s.arrow} accessibilityRole="button" accessibilityLabel="Anterior">
                <Ionicons name="chevron-back" size={22} color={PW.ink} />
              </Pressable>
              <View style={s.divider} />
            </>
          )}
          <Pressable
            onPress={cta.run}
            disabled={busy}
            style={({ pressed }) => [s.cta, pressed && s.pressed]}
            accessibilityRole="button"
          >
            {busy ? <Spinner size={20} color={PW.ink} /> : <Text style={s.ctaText} numberOfLines={1}>{cta.label}</Text>}
          </Pressable>
          {page < PAGE_COUNT - 1 && (
            <>
              <View style={s.divider} />
              <Pressable onPress={() => goTo(page + 1)} style={s.arrow} accessibilityRole="button" accessibilityLabel="Siguiente">
                <Ionicons name="chevron-forward" size={22} color={PW.ink} />
              </Pressable>
            </>
          )}
        </View>
      </View>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 12 },
  dots: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4, backgroundColor: PW.cream },
  close: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: PW.tile },
  reason: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 10,
    backgroundColor: PW.cream, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10,
  },
  reasonText: { flex: 1, fontFamily: PF.medium, fontSize: 14, lineHeight: 19, color: PW.ink },
  pager: { flex: 1 },
  page: { paddingHorizontal: 16, paddingTop: 4 },
  barWrap: { position: 'absolute', left: 16, right: 16 },
  bar: {
    height: 58, borderRadius: 16, backgroundColor: PW.cream, flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden',
    ...Shadow.lg,
  },
  arrow: { width: 58, alignItems: 'center', justifyContent: 'center' },
  divider: { width: 1, backgroundColor: PW.divider },
  cta: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pressed: { opacity: 0.6 },
  ctaText: { fontFamily: PF.semiBold, fontSize: 17, color: PW.ink },
});
