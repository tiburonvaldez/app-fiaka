import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';

// 72 emojis grouped by topic — rendered as a flat 6-col grid
export const EMOJI_LIST = [
  // Dinero / Finanzas
  '💰','💵','💸','🏦','💳','🪙',
  '📊','📈','📉','💹','🏧','💼',
  // Hogar
  '🏠','🏡','🔑','💡','🔧','🧹',
  '💧','🔌','🛋️','🪴','🛁','🪟',
  // Transporte
  '🚗','🚕','🚌','🚇','✈️','🚲',
  '🛵','⛽','🚦','🚀','🛳️','🚁',
  // Comida & Compras
  '🍕','🍔','🍜','🥗','☕','🍷',
  '🛒','🥐','🍣','🥩','🍱','🍺',
  // Salud & Fitness
  '💊','🏥','💉','🩺','🦷','👓',
  '💪','🏃','🧘','⚽','🏋️','🏊',
  // Educación & Tech
  '📚','🎓','🖥️','📱','🖊️','🔬',
  // Ocio & Entretenimiento
  '🎬','🎵','🎮','📷','🎁','🎉',
  '🎨','🎭','🎪','🎲','🎾','🏕️',
  // Ropa & Moda
  '👗','👟','👔','💄','👜','🛍️',
  '🧥','💍','👒','💅','🕶️','🎩',
  // Mascotas & Naturaleza
  '🐕','🐈','🐟','🐦','🌱','🌍',
  // Miscelánea
  '♻️','⭐','🌟','💫','🔥','✨',
];

type Props = {
  selected: string;
  onSelect: (emoji: string) => void;
};

const COLS = 6;

export function EmojiPicker({ selected, onSelect }: Props) {
  const { colors } = useTheme();

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
      nestedScrollEnabled
    >
      <View style={styles.grid}>
        {EMOJI_LIST.map((emoji) => (
          <Pressable
            key={emoji}
            style={[
              styles.cell,
              {
                backgroundColor:
                  selected === emoji ? colors.primary + '22' : 'transparent',
                borderColor:
                  selected === emoji ? colors.primary : 'transparent',
              },
            ]}
            onPress={() => onSelect(emoji)}
            hitSlop={4}
          >
            <Text style={styles.emoji}>{emoji}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const CELL_SIZE = Math.floor(100 / COLS);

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
  emoji: { fontSize: 24 },
});
