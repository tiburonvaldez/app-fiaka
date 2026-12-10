import { View, Text, StyleSheet } from 'react-native';

import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { EntryBackdrop, EntryButton, EASE_OUT, entryStyles, rise } from '@/src/components/entry/EntryUI';
import { bankById } from '@/src/constants/banks';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

/** Las tarjetas entran desde abajo, una detrás de otra; la inclinación va en un View interno. */
function cardIn(delay: number) {
  return FadeInDown.duration(720)
    .delay(delay)
    .easing(EASE_OUT)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 28 }] })
    .reduceMotion(ReduceMotion.System);
}

const BARS = [0.4, 0.62, 0.48, 0.8, 1];

/** Primera pantalla sin sesión: qué es Fiaka antes de pedir mail y contraseña. */
export default function WelcomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const visa = bankById('galicia')?.color ?? colors.accentAmber;

  return (
    <View style={[s.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
      <EntryBackdrop glow />

      <View style={s.brand}>
        <View style={[s.mark, { backgroundColor: colors.onBrandSurface }]}>
          <Text style={[s.markLetter, { color: colors.entryMid }]}>f</Text>
        </View>
        <Text style={[s.brandName, { color: colors.onBrand }]}>fiaka</Text>
      </View>

      {/* Ilustración con datos de ejemplo */}
      <View style={s.stage} accessible accessibilityLabel="Ejemplo: tu total, una tarjeta en cuotas y los gastos de tu casa">
        <Animated.View entering={cardIn(0)} style={[s.abs, { left: 0, top: 16 }]}>
          <View style={[s.cardTotal, { backgroundColor: colors.onBrandSurface, boxShadow: `0 28px 48px -16px ${colors.shadowDeep}`, transform: [{ rotate: '-4deg' }] }]}>
            <Text style={[s.small, s.muted, { color: colors.brandDeep }]}>Total</Text>
            <Text style={[s.totalAmount, entryStyles.num, { color: colors.brandDeep }]}>$ 245.300</Text>
            <Text style={[s.smallStrong, entryStyles.num, { color: colors.entryMid }]}>+ $ 18.400 este mes</Text>
            <View style={s.mini}>
              {BARS.map((h, i) => (
                <View key={i} style={[s.miniBar, { height: `${h * 100}%`, backgroundColor: i === BARS.length - 1 ? colors.entryMid : colors.brandTint }]} />
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={cardIn(90)} style={[s.abs, { right: 0, top: 128 }]}>
          <View style={[s.cardVisa, { backgroundColor: colors.brandDeep, boxShadow: `0 24px 44px -12px ${colors.shadowDeep}`, transform: [{ rotate: '5deg' }] }]}>
            <View style={s.rowBetween}>
              <Text style={[s.cardTitle, { color: colors.onBrand }]}>Visa sueldo</Text>
              <View style={[s.chip, { backgroundColor: visa }]} />
            </View>
            <Text style={[s.visaAmount, entryStyles.num, { color: colors.onBrand }]}>$ 42.000</Text>
            <Text style={[s.small, entryStyles.num, { color: colors.onBrandMuted, marginTop: 4 }]}>Cuota 3 de 12 · vence el 10</Text>
          </View>
        </Animated.View>

        <Animated.View entering={cardIn(160)} style={[s.abs, { left: 24, top: 232 }]}>
          <View style={[s.cardHome, { backgroundColor: colors.brandTint, boxShadow: `0 22px 40px -14px ${colors.shadowDeep}`, transform: [{ rotate: '-1.5deg' }] }]}>
            <View style={s.rowBetween}>
              <Text style={[s.cardTitle, { color: colors.brandDeep }]}>Casa · diciembre</Text>
              <Text style={[s.cardTitle, entryStyles.num, { color: colors.brandDeep }]}>$ 318.000</Text>
            </View>
            <View style={s.split}>
              <View style={[s.splitPart, { width: '58%', backgroundColor: colors.entryMid }]} />
              <View style={[s.splitPart, { flex: 1, backgroundColor: colors.accentAmber }]} />
            </View>
            <View style={s.rowBetween}>
              <Text style={[s.tiny, s.muted, entryStyles.num, { color: colors.brandDeep }]}>Ana 58%</Text>
              <Text style={[s.tiny, s.muted, entryStyles.num, { color: colors.brandDeep }]}>Tomás 42%</Text>
            </View>
          </View>
        </Animated.View>
      </View>

      <View style={s.bottom}>
        <Animated.Text entering={rise(0)} style={[s.title, { color: colors.onBrand }]} accessibilityRole="header">
          Tu plata y la de tu casa, en orden.
        </Animated.Text>
        <Animated.Text entering={rise(1)} style={[s.lede, { color: colors.onBrandMuted }]}>
          Cuentas, tarjetas en cuotas y gastos compartidos en un solo lugar.
        </Animated.Text>
        <Animated.View entering={rise(2)} style={s.actions}>
          <EntryButton variant="cream" label="Crear cuenta" onPress={() => router.push('/(auth)/register')} />
          <EntryButton variant="ghost" label="Ya tengo cuenta" onPress={() => router.push('/(auth)/login')} />
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  markLetter: { fontFamily: FontFamily.extraBold, fontSize: 18 },
  brandName: { fontFamily: FontFamily.bold, fontSize: 20, letterSpacing: -0.2 },
  stage: { height: 300, marginTop: 16 },
  abs: { position: 'absolute' },
  cardTotal: { width: 244, borderRadius: 20, padding: 20 },
  small: { fontFamily: FontFamily.medium, fontSize: 13 },
  smallStrong: { fontFamily: FontFamily.medium, fontSize: 13, marginTop: 4 },
  totalAmount: { fontFamily: FontFamily.bold, fontSize: 32, letterSpacing: -0.6, marginTop: 4 },
  mini: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 40, marginTop: 16 },
  miniBar: { flex: 1, borderRadius: 4 },
  cardVisa: { width: 196, borderRadius: 18, padding: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: FontFamily.semiBold, fontSize: 14 },
  chip: { width: 24, height: 16, borderRadius: 4 },
  visaAmount: { fontFamily: FontFamily.bold, fontSize: 22, letterSpacing: -0.2, marginTop: 16 },
  cardHome: { width: 240, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  split: { flexDirection: 'row', gap: 2, height: 8, marginTop: 2 },
  splitPart: { borderRadius: 4 },
  tiny: { fontFamily: FontFamily.regular, fontSize: 12.5 },
  muted: { opacity: 0.75 },
  bottom: { marginTop: 'auto' },
  title: { fontFamily: FontFamily.bold, fontSize: 38, lineHeight: 41, letterSpacing: -0.95 },
  lede: { marginTop: 12, fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 23 },
  actions: { marginTop: 32, gap: 12 },
});
