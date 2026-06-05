import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

type Props = { onDone: () => void };

export function SplashAnimation({ onDone }: Props) {
  // Letter F
  const fScale = useSharedValue(0.2);
  const fOpacity = useSharedValue(0);

  // "iaka" text
  const iakaX = useSharedValue(30);
  const iakaOpacity = useSharedValue(0);

  // Tagline
  const tagOpacity = useSharedValue(0);

  // Underline
  const lineScale = useSharedValue(0);

  // Decorative circles
  const circle1Scale = useSharedValue(0);
  const circle2Scale = useSharedValue(0);

  // Full overlay fade out
  const overlayOpacity = useSharedValue(1);

  useEffect(() => {
    // Circles bloom
    circle1Scale.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) });
    circle2Scale.value = withDelay(100, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));

    // F springs in
    fScale.value = withSpring(1, { damping: 12, stiffness: 180 });
    fOpacity.value = withTiming(1, { duration: 200 });

    // "iaka" slides in after F appears
    iakaX.value = withDelay(220, withSpring(0, { damping: 18, stiffness: 200 }));
    iakaOpacity.value = withDelay(220, withTiming(1, { duration: 250 }));

    // Tagline fades in
    tagOpacity.value = withDelay(480, withTiming(1, { duration: 300 }));

    // Underline grows
    lineScale.value = withDelay(560, withSpring(1, { damping: 14, stiffness: 180 }));

    // Fade out whole overlay after hold
    overlayOpacity.value = withDelay(
      1400,
      withTiming(0, { duration: 380, easing: Easing.in(Easing.cubic) }, () => {
        runOnJS(onDone)();
      }),
    );
  }, []);

  const fStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fScale.value }],
    opacity: fOpacity.value,
  }));

  const iakaStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: iakaX.value }],
    opacity: iakaOpacity.value,
  }));

  const tagStyle = useAnimatedStyle(() => ({ opacity: tagOpacity.value }));

  const lineStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: lineScale.value }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));

  const c1Style = useAnimatedStyle(() => ({ transform: [{ scale: circle1Scale.value }] }));
  const c2Style = useAnimatedStyle(() => ({ transform: [{ scale: circle2Scale.value }] }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, overlayStyle]}>
      {/* Decorative background circles */}
      <Animated.View style={[styles.circle1, c1Style]} />
      <Animated.View style={[styles.circle2, c2Style]} />

      {/* Logo group */}
      <View style={styles.logoRow}>
        <Animated.Text style={[styles.letterF, fStyle]}>F</Animated.Text>
        <Animated.Text style={[styles.letterRest, iakaStyle]}>iaka</Animated.Text>
      </View>

      {/* Underline */}
      <Animated.View style={[styles.underline, lineStyle]} />

      {/* Tagline */}
      <Animated.Text style={[styles.tagline, tagStyle]}>
        Gestión financiera
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  circle1: {
    position: 'absolute',
    top: -80,
    right: -60,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  circle2: {
    position: 'absolute',
    bottom: -100,
    left: -80,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  letterF: {
    fontSize: 72,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: -2,
    lineHeight: 76,
  },
  letterRest: {
    fontSize: 60,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.92)',
    letterSpacing: -1,
    lineHeight: 72,
    paddingBottom: 2,
  },
  underline: {
    width: 120,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.5)',
    marginTop: 8,
    transformOrigin: 'left',
  },
  tagline: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
});
