import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

export const COLOR_LIST = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#a855f7', '#ec4899', '#64748b', '#334155',
];

type Props = {
  selected: string;
  onSelect: (color: string) => void;
};

export function ColorPicker({ selected, onSelect }: Props) {
  return (
    <View style={styles.grid}>
      {COLOR_LIST.map((color) => (
        <Pressable
          key={color}
          style={[
            styles.dot,
            { backgroundColor: color },
            selected === color && styles.dotSelected,
          ]}
          onPress={() => onSelect(color)}
          hitSlop={6}
        >
          {selected === color && (
            <Text style={styles.check}>✓</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  dot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotSelected: {
    borderWidth: 3,
    borderColor: '#fff',
    ...Platform.select({
      web: { boxShadow: '0 2px 6px rgba(0,0,0,0.25)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 4,
      },
    }),
  },
  check: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '700',
    includeFontPadding: false,
  },
});
