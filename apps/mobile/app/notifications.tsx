import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertsService, type AlertItem, type AlertTone } from '@/src/services/alerts.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, FontFamily } from '@/src/theme';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';

// Campanita: los avisos de Fiaka (ver alerts.service) con los nuevos arriba.
// Al abrirla quedan todos vistos y el número rojo del Inicio vuelve a cero.

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const [items, setItems] = useState<AlertItem[]>([]);
  // Lo visto ANTES de abrir: separa "nuevos" de "anteriores" mientras la pantalla está abierta.
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [feed, seenBefore] = await Promise.all([
        AlertsService.getFeed(user, currentHousehold?.id ?? null),
        AlertsService.getSeen(),
      ]);
      setItems(feed);
      setSeen(seenBefore);
      AlertsService.markSeen(feed);
    } finally {
      setIsLoading(false);
    }
  }, [user, currentHousehold]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const s = styles(colors);
  const toneColor = (t: AlertTone) => (t === 'error' ? colors.error : t === 'warning' ? colors.warning : colors.primary);
  const toneBg = (t: AlertTone) => (t === 'error' ? colors.errorLight : t === 'warning' ? colors.warningLight : colors.primaryLight);

  return (
    <View style={[s.container, { paddingTop: insets.top + 48 }]}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Notificaciones</Text>
        <View style={s.backBtn} />
      </View>
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      {isLoading ? (
        <ScreenLoader />
      ) : items.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="notifications-outline" size={36} color={colors.textTertiary} />
          <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>Todo en orden</Text>
          <Text style={[s.emptyText, { color: colors.textSecondary }]}>
            Acá aparecen los presupuestos que se acercan al límite, las recurrentes por confirmar y las tarjetas por vencer.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
          {groups(items, seen).map((it) => typeof it === 'string' ? (
            <Text key={it} style={[s.section, { color: colors.textTertiary }]}>{it}</Text>
          ) : (
            <Pressable
              key={it.key}
              onPress={() => router.push(it.route as Parameters<typeof router.push>[0])}
              style={({ pressed }) => [s.row, { borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
            >
              <View style={[s.icon, { backgroundColor: toneBg(it.tone) }]}>
                <Ionicons name={it.icon} size={18} color={toneColor(it.tone)} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.title, { color: colors.textPrimary }]}>{it.title}</Text>
                <Text style={[s.body, { color: colors.textSecondary }]}>{it.body}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** Nuevos primero; los títulos de sección solo si hay de los dos tipos. */
function groups(items: AlertItem[], seen: Set<string>): (AlertItem | string)[] {
  const nuevos = items.filter((i) => !seen.has(i.key));
  const anteriores = items.filter((i) => seen.has(i.key));
  if (nuevos.length === 0 || anteriores.length === 0) return items;
  return ['NUEVOS', ...nuevos, 'ANTERIORES', ...anteriores];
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
    hairline: { height: 0.5 },
    section: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.2, marginHorizontal: 20, marginTop: 20, marginBottom: 2 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, paddingVertical: 14, borderBottomWidth: 0.5 },
    icon: { width: 36, height: 36, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 15, fontFamily: FontFamily.semiBold },
    body: { fontSize: 13, fontFamily: FontFamily.regular, lineHeight: 18 },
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
