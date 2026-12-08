import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { openPlans, usePlan } from '@/src/hooks/usePlan';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

/**
 * Publicidad de Gratis: un solo lugar (Inicio), nunca mientras se carga un
 * gasto. Hoy es un espacio de prueba.
 * TODO(publicidad): conectar la red de anuncios cuando se elija una.
 */
export function AdBanner() {
  const { colors } = useTheme();
  const { can } = usePlan();
  if (can('sin_publicidad')) return null;

  return (
    <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={s.head}>
        <Text style={[s.tag, { color: colors.textTertiary, borderColor: colors.border }]}>Publicidad</Text>
        <Pressable
          onPress={() => openPlans({ pagina: 3 })}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Sacar la publicidad con Premium"
        >
          <Text style={[s.link, { color: colors.primary }]}>Sacala con Premium</Text>
        </Pressable>
      </View>
      <View style={[s.slot, { backgroundColor: colors.background }]}>
        <Ionicons name="megaphone-outline" size={18} color={colors.textTertiary} />
        <Text style={[s.slotText, { color: colors.textTertiary }]}>Espacio para un aviso</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: { fontFamily: FontFamily.medium, fontSize: 12, borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  link: { fontFamily: FontFamily.semiBold, fontSize: 13 },
  slot: { height: 64, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  slotText: { fontFamily: FontFamily.medium, fontSize: 13 },
});
