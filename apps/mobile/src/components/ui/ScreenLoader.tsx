import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/src/hooks/useTheme';

/**
 * Indicador de carga propio de Fiaka para pantallas y secciones: tres barritas
 * tipo gráfico que suben y bajan, siempre centrado en el espacio disponible.
 * Reemplaza al Spinner suelto con `marginTop`, que en un contenedor sin
 * `alignItems: 'center'` quedaba pegado arriba a la izquierda.
 * (El Spinner sigue para los botones: "Guardar", "Crear", etc.)
 */

const BAR_W = 6;
const MIN_H = 8;
const MAX_H = 26;

function Bar({ delay, color }: { delay: number; color: string }) {
  const h = useSharedValue(MIN_H);

  useEffect(() => {
    h.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(MAX_H, { duration: 380, easing: Easing.out(Easing.cubic) }),
          withTiming(MIN_H, { duration: 380, easing: Easing.in(Easing.cubic) }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(h);
  }, []);

  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[s.bar, { backgroundColor: color }, style]} />;
}

export function ScreenLoader({ style }: { style?: ViewStyle }) {
  const { colors } = useTheme();
  return (
    <View style={[s.root, style]} accessibilityRole="progressbar" accessibilityLabel="Cargando">
      <View style={s.bars}>
        <Bar delay={0} color={colors.primary} />
        <Bar delay={140} color={colors.primary} />
        <Bar delay={280} color={colors.primary} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // flex: 1 para centrarse en la pantalla; minHeight para cuando está dentro
  // de una lista o sección sin altura propia.
  root: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: MAX_H },
  bar: { width: BAR_W, borderRadius: 2 },
});
