import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CATEGORY_ICONS, type CategoryIcon } from '@fiaka/shared';

import { useTheme } from '@/src/hooks/useTheme';

type Props = {
  selected: string;
  onSelect: (icon: CategoryIcon) => void;
};

const COLS = 6;

export function IconPicker({ selected, onSelect }: Props) {
  const { colors } = useTheme();

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
      nestedScrollEnabled
    >
      <View style={styles.grid}>
        {CATEGORY_ICONS.map((icon) => (
          <Pressable
            key={icon}
            style={[
              styles.cell,
              {
                backgroundColor:
                  selected === icon ? colors.primary + '22' : 'transparent',
                borderColor:
                  selected === icon ? colors.primary : 'transparent',
              },
            ]}
            onPress={() => onSelect(icon)}
            hitSlop={4}
          >
            <Ionicons
              name={icon}
              size={22}
              color={selected === icon ? colors.primary : colors.textSecondary}
            />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const CELL_SIZE = 100 / COLS;

const styles = StyleSheet.create({
  scroll: { maxHeight: 220 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${CELL_SIZE}%` as `${number}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 2,
  },
});
