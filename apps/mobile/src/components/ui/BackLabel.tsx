import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

/**
 * Contenido del botón "Volver" de los encabezados (va dentro del Pressable de
 * cada pantalla). Antes cada pantalla ponía un <Text> suelto sin fontFamily, y
 * el celular lo dibujaba con su letra del sistema: se veía más finito que el
 * resto de la app. Acá usa Geist en seminegrita y una flechita.
 */
export function BackLabel() {
  const { colors } = useTheme();
  return (
    <View style={s.row}>
      <Ionicons name="chevron-back" size={18} color={colors.primary} />
      <Text style={[s.label, { color: colors.primary }]} numberOfLines={1}>Volver</Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -4 },
  label: { fontSize: 16, fontFamily: FontFamily.semiBold },
});
