import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CATEGORY_ICONS, type CategoryIcon } from '@fiaka/shared';

import { useTheme } from '@/src/hooks/useTheme';

type Props = {
  selected: string;
  onSelect: (icon: CategoryIcon) => void;
};

// Grilla completa, SIN ScrollView propio: antes tenía uno de 220px de alto
// metido dentro del scroll del formulario (Objetivos, Categorías), y en
// Android ese scroll anidado dentro de un Modal se rompía al bajar y los
// íconos desaparecían. Con 8 columnas entran todos sin hacer la hoja eterna;
// el que scrollea es el formulario.
const COLS = 8;

export function IconPicker({ selected, onSelect }: Props) {
  const { colors } = useTheme();
  // Tamaño de celda en píxeles, medido: `width: '12.5%'` + `aspectRatio: 1`
  // dentro de un flexWrap en Android no respeta el cuadrado (las celdas
  // salían más bajas que anchas y el ícono quedaba corrido hacia abajo).
  const [cell, setCell] = useState(0);

  return (
    <View style={styles.grid} onLayout={(e) => setCell(Math.floor(e.nativeEvent.layout.width / COLS))}>
      {cell > 0 && CATEGORY_ICONS.map((icon) => {
        const on = selected === icon;
        return (
          <Pressable
            key={icon}
            style={[
              styles.cell,
              {
                width: cell,
                height: cell,
                backgroundColor: on ? colors.primary + '22' : 'transparent',
                borderColor: on ? colors.primary : 'transparent',
              },
            ]}
            onPress={() => onSelect(icon)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={icon}
          >
            <Ionicons name={icon} size={20} color={on ? colors.primary : colors.textSecondary} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
