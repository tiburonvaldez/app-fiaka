import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';

import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

type Props = { onDone: () => void };

export function SplashAnimation({ onDone }: Props) {
  const { colors } = useTheme();

  const wordScale = useSharedValue(0.94);
  const wordOpacity = useSharedValue(0);
  const ruleScale = useSharedValue(0);
  const taglineOpacity = useSharedValue(0);
  const overlayOpacity = useSharedValue(1);

  useEffect(() => {
    wordScale.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
    wordOpacity.value = withTiming(1, { duration: 320 });

    ruleScale.value = withDelay(300, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));

    taglineOpacity.value = withDelay(420, withTiming(1, { duration: 280 }));

    overlayOpacity.value = withDelay(1650, withTiming(0, { duration: 340, easing: Easing.in(Easing.cubic) }, () => {
      runOnJS(onDone)();
    }));
  }, []);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: wordOpacity.value, transform: [{ scale: wordScale.value }] }));
  const ruleStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: ruleScale.value }] }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: taglineOpacity.value }));

  const s = styles(colors);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, overlayStyle]}>
      <Animated.Text style={[s.wordmark, wordStyle, { color: colors.textPrimary }]}>Fiaka</Animated.Text>
      <Animated.View style={[s.rule, ruleStyle, { backgroundColor: colors.primary }]} />
      <Animated.Text style={[s.tagline, taglineStyle, { color: colors.textSecondary }]}>
        Gestión financiera familiar
      </Animated.Text>
    </Animated.View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: {
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 999,
    },
    wordmark: {
      fontSize: 72,
      fontFamily: FontFamily.extraBold,
      letterSpacing: -1.6,
    },
    rule: {
      width: 42,
      height: 3,
      borderRadius: 2,
      marginTop: 18,
      marginBottom: 16,
    },
    tagline: {
      fontSize: 15,
      fontFamily: FontFamily.medium,
      letterSpacing: 0.3,
    },
  });
