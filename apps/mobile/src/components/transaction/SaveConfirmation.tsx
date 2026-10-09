import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  useAnimatedStyle,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

/**
 * Pantalla breve que aparece al guardar un movimiento: un tilde que se dibuja,
 * el monto, "Categoría · Método" y un dato útil del mes. Vuelve sola a los
 * ~1,6 s (o antes si se toca). Pedido del usuario (2026-10-09): "Pantalla de
 * confirmación breve" + "dato útil del mes".
 */

export type SaveConfirmationData = {
  title: string;
  amount: string;
  color: string;
  detail: string;
  /** Llega un poco después (sale de una consulta): aparece con un fundido. */
  insight?: string | null;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const SIZE = 84;
const R = 38;
const CIRC = 2 * Math.PI * R;
const CHECK_LEN = 48;
const DURATION_MS = 1700;

export function SaveConfirmation({ data, onDone }: { data: SaveConfirmationData | null; onDone: () => void }) {
  const { colors } = useTheme();
  const ring = useSharedValue(0);
  const check = useSharedValue(0);
  const lift = useSharedValue(12);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!data) return;
    doneRef.current = false;
    ring.value = 0;
    check.value = 0;
    lift.value = 12;
    ring.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
    check.value = withDelay(320, withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) }));
    lift.value = withSpring(0, { damping: 18, stiffness: 180 });
    const t = setTimeout(finish, DURATION_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.title, data?.amount]);

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  }

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: CIRC * (1 - ring.value) }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LEN * (1 - check.value) }));
  const textStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));

  if (!data) return null;

  return (
    <Animated.View entering={FadeIn.duration(160)} style={[StyleSheet.absoluteFill, s.root, { backgroundColor: colors.background }]}>
      <Pressable style={s.press} onPress={finish} accessibilityRole="button" accessibilityLabel="Cerrar confirmación">
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={data.color}
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            animatedProps={ringProps}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
          <AnimatedPath
            d="M27 43 L37 53 L58 32"
            stroke={data.color}
            strokeWidth={3.5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={CHECK_LEN}
            animatedProps={checkProps}
          />
        </Svg>

        <Animated.View style={[s.texts, textStyle]}>
          <Text style={[s.title, { color: colors.textSecondary }]}>{data.title}</Text>
          <Text style={[s.amount, { color: data.color }]}>{data.amount}</Text>
          <Text style={[s.detail, { color: colors.textTertiary }]} numberOfLines={2}>{data.detail}</Text>
          <View style={s.insightSlot}>
            {data.insight ? (
              <Animated.Text entering={FadeIn.duration(220)} style={[s.insight, { color: colors.textPrimary }]}>
                {data.insight}
              </Animated.Text>
            ) : null}
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { zIndex: 20 },
  press: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 22 },
  texts: { alignItems: 'center', gap: 6 },
  title: { fontSize: 14, fontFamily: FontFamily.semiBold, letterSpacing: 0.4 },
  amount: { fontSize: 36, fontFamily: FontFamily.bold, letterSpacing: -1 },
  detail: { fontSize: 14, fontFamily: FontFamily.medium, textAlign: 'center' },
  insightSlot: { minHeight: 44, marginTop: 14, justifyContent: 'center' },
  insight: { fontSize: 15, fontFamily: FontFamily.medium, textAlign: 'center', lineHeight: 21 },
});
