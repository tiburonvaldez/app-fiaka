import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/src/hooks/useTheme';
import { useToastStore } from '@/src/stores/toast.store';
import { FontFamily } from '@/src/theme';

// Estilo Editorial (pedido del usuario, 2026-10-14): superficie de tarjeta,
// borde fino, 4px de radio y una etiqueta chica en mayúscula con el color del
// tipo. Nada de bloque de color lleno ni ícono en círculo.
const LABEL = { success: 'LISTO', error: 'ERROR', info: 'AVISO' };

export function Toast() {
  const { visible, message, type, action, hide } = useToastStore();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Distancia y escala chicas a propósito: la animación tiene que notarse
  // apenas, no "caer" desde arriba.
  const translateY = useSharedValue(-24);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.97);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (visible) {
      // Sin rebote: withTiming + ease-out nunca overshootea, a diferencia de
      // withSpring, que quedaba visualmente muy saltarín para un toast.
      translateY.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
      opacity.value = withTiming(1, { duration: 200 });
      scale.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });

      timerRef.current = setTimeout(() => {
        hide();
      }, action ? 4500 : 2800);
    } else {
      translateY.value = withTiming(-24, { duration: 220 });
      opacity.value = withTiming(0, { duration: 200 });
      scale.value = withTiming(0.97, { duration: 200 });
    }

    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [visible, message]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
    opacity: opacity.value,
  }));

  const tone = type === 'success' ? colors.primary : type === 'error' ? colors.expense : colors.textSecondary;

  return (
    <Animated.View
      style={[
        styles.container,
        { top: insets.top + 12, backgroundColor: colors.surface, borderColor: colors.border },
        animStyle,
        { pointerEvents: action ? 'box-none' : 'none' },
      ]}
    >
      <View style={styles.body}>
        <Text style={[styles.label, { color: tone }]}>{LABEL[type]}</Text>
        <Text style={[styles.message, { color: colors.textPrimary }]} numberOfLines={2}>{message}</Text>
      </View>
      {action && (
        <Pressable
          onPress={() => { action.onPress(); hide(); }}
          hitSlop={8}
          style={styles.actionBtn}
        >
          <Text style={[styles.actionLabel, { color: colors.primary }]}>{action.label}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    // Sombra mínima solo para separarlo del contenido que tapa.
    ...Platform.select({
      web: { boxShadow: '0 2px 8px rgba(0,0,0,0.08)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
        elevation: 3,
      },
    }),
    zIndex: 9999,
  },
  body: { flex: 1, gap: 2 },
  label: { fontSize: 10.5, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
  message: { fontSize: 13.5, fontFamily: FontFamily.regular, lineHeight: 19 },
  actionBtn: { paddingVertical: 4, paddingHorizontal: 4 },
  actionLabel: { fontSize: 13, fontFamily: FontFamily.semiBold, textDecorationLine: 'underline' },
});
