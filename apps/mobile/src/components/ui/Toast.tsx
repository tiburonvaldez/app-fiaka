import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/src/stores/toast.store';

const CONFIG = {
  success: { emoji: '✓', bg: '#22c55e', border: '#16a34a' },
  error:   { emoji: '✗', bg: '#ef4444', border: '#dc2626' },
  info:    { emoji: 'ℹ', bg: '#3b82f6', border: '#2563eb' },
};

export function Toast() {
  const { visible, message, type, hide } = useToastStore();
  const insets = useSafeAreaInsets();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const translateY = useSharedValue(-120);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.9);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (visible) {
      translateY.value = withSpring(0, { damping: 16, stiffness: 300 });
      opacity.value = withTiming(1, { duration: 180 });
      scale.value = withSpring(1, { damping: 14, stiffness: 280 });

      timerRef.current = setTimeout(() => {
        hide();
      }, 2800);
    } else {
      translateY.value = withTiming(-120, { duration: 280 });
      opacity.value = withTiming(0, { duration: 220 });
      scale.value = withTiming(0.92, { duration: 220 });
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
        { pointerEvents: 'none' },
      ]}
    >
      <View style={styles.iconWrap}>
        <Text style={styles.icon}>{cfg.emoji}</Text>
      </View>
      <Text style={styles.message} numberOfLines={2}>{message}</Text>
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
});
