import { View, Text, StyleSheet, Pressable } from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, FontFamily } from '@/src/theme';
import { BackLabel } from '@/src/components/ui/BackLabel';

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const s = styles(colors);

  return (
    <View style={[s.container, { paddingTop: insets.top + 48 }]}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Notificaciones</Text>
        <View style={s.backBtn} />
      </View>

      <View style={s.empty}>
        <Ionicons name="notifications-outline" size={36} color={colors.textTertiary} />
        <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>Sin notificaciones</Text>
        <Text style={[s.emptyText, { color: colors.textSecondary }]}>
          Acá vas a ver los avisos de presupuestos y resúmenes de Fiaka.
        </Text>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    // Ancho fijo suficiente para "Volver" en una línea; el spacer del otro
    // extremo usa el mismo estilo para que el título quede realmente centrado.
    backBtn: { width: 90 },
    backLabel: { color: colors.primary, fontSize: 16 },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 40,
      paddingBottom: 80,
    },
    emptyTitle: { fontSize: 15, fontFamily: FontFamily.semiBold },
    emptyText: { fontSize: 13, fontFamily: FontFamily.regular, textAlign: 'center', lineHeight: 19 },
  });
