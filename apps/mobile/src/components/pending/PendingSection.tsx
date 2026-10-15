import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { PendingItem } from '@/src/services/pending.service';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { pendingVisual } from './PendingDeck';

// Sección "Pendientes" del Inicio: todo lo que falta resolver (lo que se dejó
// para "Más tarde" en el bloque y lo que todavía no vence). Cada renglón abre
// el bloque con ese pendiente; "Resolver ahora" lo abre con todos.

export function PendingSection({ items, onOpen }: { items: PendingItem[]; onOpen: (items: PendingItem[]) => void }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;

  return (
    <View style={{ gap: 10 }} accessibilityLabel="Pendientes">
      <View style={s.header}>
        <View style={s.headerLeft}>
          <Text style={[s.overline, { color: colors.textTertiary }]}>PENDIENTES</Text>
          <View style={[s.count, { backgroundColor: colors.warningLight }]}>
            <Text style={[s.countText, { color: colors.warning }]}>{items.length}</Text>
          </View>
        </View>
        <Pressable onPress={() => onOpen(items)} hitSlop={10}>
          <Text style={[s.link, { color: colors.primary }]}>Resolver ahora</Text>
        </Pressable>
      </View>

      <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {items.map((it, i) => {
          const v = pendingVisual(it.kind, colors);
          return (
            <View key={it.key} style={[s.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={[s.icon, { backgroundColor: v.bg }]}>
                <Ionicons name={v.icon} size={19} color={v.color} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={[s.title, { color: colors.textPrimary }]} numberOfLines={1}>{it.listTitle}</Text>
                <Text style={[s.sub, { color: colors.textSecondary }]} numberOfLines={1}>{it.listSub}</Text>
              </View>
              <Pressable
                onPress={() => onOpen([it])}
                style={({ pressed }) => [s.action, { borderColor: colors.primary, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
              >
                <Text style={[s.actionLabel, { color: colors.primary }]}>{it.listAction}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overline: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
  count: { minWidth: 22, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, fontFamily: FontFamily.bold },
  link: { fontSize: 14, fontFamily: FontFamily.semiBold },
  card: { borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontFamily: FontFamily.semiBold },
  sub: { fontSize: 12.5, fontFamily: FontFamily.regular },
  action: { height: 36, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 13.5, fontFamily: FontFamily.semiBold },
});
