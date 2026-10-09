import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';

import { useTheme } from '@/src/hooks/useTheme';

/**
 * Fondo para pantallas con glassmorphism: manchas de color grandes y un
 * desenfoque encima. Las tarjetas de vidrio (colors.glassBg + glassBorder) van
 * por arriba de esto. Un solo BlurView para toda la pantalla, no uno por
 * tarjeta: en Android el blur por tarjeta adentro de un scroll es caro y
 * parpadea.
 */
export function GlassBackdrop({ accent }: { accent: string }) {
  const { colors, isDark } = useTheme();

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[s.blob, s.blobTop, { backgroundColor: accent, opacity: isDark ? 0.16 : 0.11 }]} />
      <View style={[s.blob, s.blobMiddle, { backgroundColor: colors.primary, opacity: isDark ? 0.12 : 0.07 }]} />
      <View style={[s.blob, s.blobBottom, { backgroundColor: accent, opacity: isDark ? 0.1 : 0.06 }]} />
      {Platform.OS !== 'web' ? (
        <BlurView
          style={StyleSheet.absoluteFill}
          intensity={Platform.OS === 'ios' ? 80 : 60}
          tint={isDark ? 'dark' : 'light'}
          // En Android expo-blur solo desenfoca de verdad con este método.
          {...(Platform.OS === 'android' ? { experimentalBlurMethod: 'dimezisBlurView' as const } : {})}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  blob: { position: 'absolute', borderRadius: 999 },
  blobTop: { width: 320, height: 320, top: -80, right: -110 },
  blobMiddle: { width: 260, height: 260, top: 320, left: -120 },
  blobBottom: { width: 300, height: 300, bottom: -90, right: -60 },
});
