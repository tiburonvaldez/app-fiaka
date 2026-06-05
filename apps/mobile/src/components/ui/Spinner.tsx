import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';

import type { ViewStyle } from 'react-native';

type Props = { color?: string; size?: number; style?: ViewStyle };

export function Spinner({ color = '#ffffff', size = 22, style }: Props) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 750,
        useNativeDriver: false,
      }),
    ).start();
    return () => rotation.stopAnimation();
  }, [rotation]);

  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
          borderTopColor: 'transparent',
          transform: [{ rotate: spin }],
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2.5 },
});
