import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  formatPlanPrice,
  PAID_PLANS,
  PLANS,
  TRIAL_DAYS,
  TRIAL_WARNING_DAY,
  YEARLY_SAVING_PERCENT,
  type BillingPeriod,
  type PaidPlanId,
} from '@fiaka/shared';

import { Toast } from '@/src/components/ui/Toast';
import { usePlan } from '@/src/hooks/usePlan';
import { PlanService } from '@/src/services/plan.service';
import { notifyInfo } from '@/src/utils/notify';

import { PF, PW } from './paywallTheme';

const SHOWN_KEY = 'fiaka_trial_warning_shown';

/**
 * Día 12 de la prueba: "Tu prueba termina en 2 días". Sale una vez por prueba,
 * al entrar al Inicio. `blocked`: si hay otro bloque abierto (pendientes), espera.
 */
export function TrialEndingSheet({ blocked = false }: { blocked?: boolean }) {
  const insets = useSafeAreaInsets();
  const { plan } = usePlan();
  const [open, setOpen] = useState(false);
  const [elegido, setElegido] = useState<PaidPlanId>('premium');
  const [periodo, setPeriodo] = useState<BillingPeriod>('anual');

  const due = !!plan?.enPrueba && plan.diasPrueba <= TRIAL_DAYS - TRIAL_WARNING_DAY && !!plan.pruebaFin;

  useEffect(() => {
    if (!due || blocked || open || !plan?.pruebaFin) return;
    const key = plan.pruebaFin;
    AsyncStorage.getItem(SHOWN_KEY).then((shown) => {
      if (shown === key) return;
      AsyncStorage.setItem(SHOWN_KEY, key).catch(() => {});
      if (plan.plan !== 'gratis') setElegido(plan.plan);
      setOpen(true);
    }).catch(() => {});
  }, [due, blocked, open, plan]);

  async function elegir() {
    await PlanService.subscribe(elegido, periodo);
    notifyInfo(`Muy pronto vas a poder pagar ${PLANS[elegido].nombre} desde fiaka. No se cobró nada.`);
  }

  const dias = plan?.diasPrueba ?? 2;

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <Pressable style={s.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Cerrar" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={s.handle} />
        <Text style={s.title}>Tu prueba termina en {dias} {dias === 1 ? 'día' : 'días'}</Text>
        <Text style={s.lede}>Elegí con qué plan seguís. Si no elegís nada, volvés a Gratis y no se borra nada.</Text>

        <View style={s.period}>
          {(['anual', 'mensual'] as const).map((p) => {
            const on = periodo === p;
            return (
              <Pressable
                key={p}
                onPress={() => setPeriodo(p)}
                style={[s.periodBtn, on && s.periodOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[s.periodText, on && s.onGreen]}>{p === 'anual' ? 'Anual' : 'Mensual'}</Text>
                {p === 'anual' && <Text style={[s.save, on && s.onGreen]}>Ahorrás {YEARLY_SAVING_PERCENT}%</Text>}
              </Pressable>
            );
          })}
        </View>

        <View style={s.plans}>
          {PAID_PLANS.map((id) => {
            const on = elegido === id;
            const def = PLANS[id];
            const precio = periodo === 'anual' ? `${formatPlanPrice(def.precioAnual)} por año` : `${formatPlanPrice(def.precioMensual)} por mes`;
            return (
              <Pressable
                key={id}
                onPress={() => setElegido(id)}
                style={[s.plan, on && s.planOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <View style={[s.square, { backgroundColor: def.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.planName}>{def.nombre}</Text>
                  <Text style={s.planMeta}>{def.personas === 1 ? '1 persona' : id === 'pareja' ? '2 personas' : 'Hasta 5 personas'}</Text>
                </View>
                <Text style={s.price}>{precio}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={elegir} style={({ pressed }) => [s.cta, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Text style={s.ctaText}>Seguir con {PLANS[elegido].nombre}</Text>
        </Pressable>
        <Pressable onPress={() => setOpen(false)} style={s.later} accessibilityRole="button">
          <Text style={s.laterText}>Lo pienso después</Text>
        </Pressable>
      </View>
      <Toast />
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: PW.cream, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, gap: 14 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: PW.divider, marginBottom: 4 },
  title: { fontFamily: PF.bold, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: PW.ink },
  lede: { fontFamily: PF.medium, fontSize: 15, lineHeight: 21, color: PW.ink2 },
  period: { flexDirection: 'row', gap: 8, backgroundColor: PW.white, borderRadius: 14, padding: 4 },
  periodBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 8 },
  periodOn: { backgroundColor: PW.green },
  periodText: { fontFamily: PF.semiBold, fontSize: 15, color: PW.ink },
  save: { fontFamily: PF.medium, fontSize: 12, color: PW.ink2 },
  onGreen: { color: PW.white },
  plans: { gap: 8 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: PW.white, borderRadius: 14, padding: 12, borderWidth: 1.5, borderColor: 'transparent' },
  planOn: { borderColor: PW.green },
  square: { width: 18, height: 18, borderRadius: 5 },
  planName: { fontFamily: PF.semiBold, fontSize: 16, color: PW.ink },
  planMeta: { fontFamily: PF.medium, fontSize: 13, color: PW.ink2 },
  price: { fontFamily: PF.semiBold, fontSize: 14, color: PW.ink, fontVariant: ['tabular-nums'] },
  cta: { height: 54, borderRadius: 16, backgroundColor: PW.green, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  ctaText: { fontFamily: PF.semiBold, fontSize: 17, color: PW.white },
  later: { alignItems: 'center', paddingVertical: 6 },
  laterText: { fontFamily: PF.medium, fontSize: 15, color: PW.ink2 },
});
