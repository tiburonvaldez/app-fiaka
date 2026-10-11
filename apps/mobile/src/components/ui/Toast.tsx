import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/src/stores/toast.store';

const CONFIG = {
  // Paleta de Fiaka: verde (primary), bordó (expense) y tinta (textPrimary).
  success: { emoji: '✓', bg: '#1F5B3A', border: '#174A2F' },
  error:   { emoji: '✗', bg: '#7A1F1F', border: '#5E1717' },
  info:    { emoji: 'ℹ', bg: '#1A1A15', border: '#33332B' },
};

export function Toast() {
  const { visible, message, type, action, hide } = useToastStore();
  const insets = useSafeAreaInsets();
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

  const cfg = CONFIG[type];

  return (
    <Animated.View
      style={[
        styles.container,
        { top: insets.top + 12, backgroundColor: cfg.bg, borderColor: cfg.border },
        animStyle,
        { pointerEvents: action ? 'box-none' : 'none' },
      ]}
    >
      <View style={styles.iconWrap}>
        <Text style={styles.icon}>{cfg.emoji}</Text>
      </View>
      <Text style={styles.message} numberOfLines={2}>{message}</Text>
      {action && (
        <Pressable
          onPress={() => { action.onPress(); hide(); }}
          hitSlop={8}
          style={styles.actionBtn}
        >
          <Text style={styles.actionLabel}>{action.label}</Text>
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
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    ...Platform.select({
      web: { boxShadow: '0 4px 12px rgba(0,0,0,0.18)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 10,
        elevation: 8,
      },
    }),
    zIndex: 9999,
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 13, fontWeight: '700', color: '#fff' },
  message: { flex: 1, fontSize: 13, fontWeight: '600', color: '#fff', lineHeight: 18 },
  actionBtn: { paddingVertical: 4, paddingHorizontal: 8 },
  actionLabel: { fontSize: 13, fontWeight: '700', color: '#fff', textDecorationLine: 'underline' },
});
