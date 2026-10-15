import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

// Cartel "Próximamente" con dos cintas de obra cruzadas en X: tapa una sección
// bloqueada mientras se rehace (Ahorros, 2026-10-15). El que lo usa lo recorta
// (overflow hidden) para que las cintas salgan por los bordes.

const STRIPES = Array.from({ length: 26 }, (_, i) => i);

function Tape({ angle }: { angle: string }) {
  const { colors } = useTheme();
  return (
    <View style={[s.tape, { backgroundColor: colors.tapeYellow, transform: [{ rotate: angle }] }]}>
      {STRIPES.map((i) => (
        <View key={i} style={[s.stripe, { left: i * 28, backgroundColor: colors.tapeBlack }]} />
      ))}
    </View>
  );
}

export function ComingSoon({ body }: { body: string }) {
  const { colors } = useTheme();
  return (
    <View style={s.root} accessibilityRole="text" accessibilityLabel={`Próximamente. ${body}`}>
      <Tape angle="32deg" />
      <Tape angle="-32deg" />
      <View style={[s.sign, { backgroundColor: colors.surface, borderColor: colors.tapeBlack }]}>
        <Ionicons name="construct-outline" size={26} color={colors.textPrimary} />
        <Text style={[s.title, { color: colors.textPrimary }]}>PRÓXIMAMENTE</Text>
        <Text style={[s.body, { color: colors.textSecondary }]}>{body}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { height: 250, alignItems: 'center', justifyContent: 'center' },
  tape: { position: 'absolute', left: -80, right: -80, top: '50%', marginTop: -17, height: 34, overflow: 'hidden' },
  stripe: { position: 'absolute', top: -14, width: 14, height: 62, transform: [{ rotate: '35deg' }] },
  sign: {
    width: '76%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderRadius: 4,
    transform: [{ rotate: '-3deg' }],
  },
  title: { fontSize: 22, fontFamily: FontFamily.bold, letterSpacing: 2 },
  body: { fontSize: 13, fontFamily: FontFamily.regular, lineHeight: 18, textAlign: 'center' },
});
