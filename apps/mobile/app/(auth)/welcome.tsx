import { View, Text, Pressable, StyleSheet } from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Spacing } from '@/src/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const POINTS: { icon: IconName; text: string }[] = [
  { icon: 'wallet-outline', text: 'Sabé cuánto tenés en cada cuenta' },
  { icon: 'card-outline', text: 'Tarjetas y cuotas, sin sorpresas' },
  { icon: 'home-outline', text: 'Gastos compartidos, cuentas claras' },
];

/** Primera pantalla sin sesión: qué es Fiaka antes de pedir mail y contraseña. */
export default function WelcomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const s = styles(colors);

  return (
    <View style={[s.container, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + Spacing[6] }]}>
      <View style={s.brandRow}>
        <View style={[s.brandMark, { backgroundColor: colors.brand }]}>
          <Text style={s.brandLetter}>F</Text>
        </View>
        <Text style={[s.brandName, { color: colors.textPrimary }]}>Fiaka</Text>
      </View>

      {/* Ilustración hecha con la UI, datos de ejemplo */}
      <View style={[s.hero, { backgroundColor: colors.brand }]} accessible accessibilityLabel="Ejemplo: tu total de plata separado en efectivo y bancos">
        <Text style={s.heroLabel}>TOTAL</Text>
        <Text style={s.heroAmount}>$ 245.300</Text>
        <View style={s.heroRow}>
          <View style={s.heroCell}>
            <Text style={s.heroCellLabel}>Efectivo</Text>
            <Text style={s.heroCellAmount}>$ 38.000</Text>
          </View>
          <View style={s.heroCell}>
            <Text style={s.heroCellLabel}>Bancos</Text>
            <Text style={s.heroCellAmount}>$ 207.300</Text>
          </View>
        </View>
      </View>

      <Text style={[s.title, { color: colors.textPrimary }]}>Tu plata y la de tu casa, en orden.</Text>

      <View style={s.points}>
        {POINTS.map((p) => (
          <View key={p.text} style={s.point}>
            <Ionicons name={p.icon} size={22} color={colors.primary} />
            <Text style={[s.pointText, { color: colors.textSecondary }]}>{p.text}</Text>
          </View>
        ))}
      </View>

      <View style={s.actions}>
        <Pressable
          onPress={() => router.push('/(auth)/register')}
          style={({ pressed }) => [s.btn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Text style={[s.btnText, { color: '#FFFFFF' }]}>Crear cuenta</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/(auth)/login')}
          style={({ pressed }) => [s.btn, s.btnOutline, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Text style={[s.btnText, { color: colors.textPrimary }]}>Ya tengo cuenta</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: Spacing[6] },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    brandMark: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    brandLetter: { color: '#FFFFFF', fontFamily: FontFamily.bold, fontSize: 18 },
    brandName: { fontFamily: FontFamily.bold, fontSize: 20, letterSpacing: -0.4 },
    hero: { marginTop: 32, borderRadius: 22, padding: 20, gap: 14 },
    heroLabel: { color: '#FFFFFF', opacity: 0.85, fontFamily: FontFamily.semiBold, fontSize: 11, letterSpacing: 1.4 },
    heroAmount: { color: '#FFFFFF', fontFamily: FontFamily.monoBold, fontSize: 32, letterSpacing: -1 },
    heroRow: { flexDirection: 'row', gap: 8 },
    heroCell: { flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 12, padding: 10 },
    heroCellLabel: { color: '#FFFFFF', opacity: 0.85, fontFamily: FontFamily.regular, fontSize: 11 },
    heroCellAmount: { color: '#FFFFFF', fontFamily: FontFamily.mono, fontSize: 14 },
    title: { marginTop: 32, fontFamily: FontFamily.bold, fontSize: 32, lineHeight: 36, letterSpacing: -1.2 },
    points: { marginTop: 22, gap: 14 },
    point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    pointText: { fontFamily: FontFamily.regular, fontSize: 15 },
    actions: { marginTop: 'auto', gap: 12 },
    btn: { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    btnOutline: { borderWidth: 1 },
    btnText: { fontFamily: FontFamily.semiBold, fontSize: 16 },
  });
