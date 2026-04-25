import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';

import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/src/hooks/useTheme';
import { Shadow, Typography } from '@/src/theme';

type Tab = {
  route: string;
  label: string;
  emoji: string;
};

const TABS: Tab[] = [
  { route: '/(tabs)', label: 'Inicio', emoji: '🏠' },
  { route: '/(tabs)/personal', label: 'Movim.', emoji: '📋' },
  { route: '/(tabs)/graficos', label: 'Gráficos', emoji: '📊' },
  { route: '/(tabs)/hogar', label: 'Hogar', emoji: '🏡' },
  { route: '/(tabs)/perfil', label: 'Perfil', emoji: '👤' },
];

type Props = {
  onPressAdd: () => void;
};

export function CustomTabBar({ onPressAdd }: Props) {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const isActive = (route: string) => {
    if (route === '/(tabs)') return pathname === '/' || pathname === '/(tabs)' || pathname === '/(tabs)/index';
    return pathname.startsWith(route);
  };

  const s = styles(colors, insets.bottom);

  return (
    <View style={s.container}>
      {/* Left side: Inicio + Movim. */}
      <View style={s.side}>
        {TABS.slice(0, 2).map((tab) => {
          const active = isActive(tab.route);
          return (
            <TouchableOpacity
              key={tab.route}
              style={s.tab}
              onPress={() => router.push(tab.route as Parameters<typeof router.push>[0])}
              activeOpacity={0.7}
            >
              <Text style={[s.tabEmoji, active && s.tabEmojiActive]}>{tab.emoji}</Text>
              <Text style={[s.tabLabel, active && { color: colors.primary }]}>{tab.label}</Text>
              {active && <View style={[s.activeDot, { backgroundColor: colors.primary }]} />}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Center: botón + */}
      <View style={s.centerWrapper}>
        <TouchableOpacity style={[s.addButton, { backgroundColor: colors.primary }]} onPress={onPressAdd} activeOpacity={0.85}>
          <Text style={s.addIcon}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Right side: Gráficos + Hogar + Perfil */}
      <View style={s.side}>
        {TABS.slice(2).map((tab) => {
          const active = isActive(tab.route);
          return (
            <TouchableOpacity
              key={tab.route}
              style={s.tab}
              onPress={() => router.push(tab.route as Parameters<typeof router.push>[0])}
              activeOpacity={0.7}
            >
              <Text style={[s.tabEmoji, active && s.tabEmojiActive]}>{tab.emoji}</Text>
              <Text style={[s.tabLabel, active && { color: colors.primary }]}>{tab.label}</Text>
              {active && <View style={[s.activeDot, { backgroundColor: colors.primary }]} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors'], bottomInset: number) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingBottom: bottomInset > 0 ? bottomInset : 8,
      paddingTop: 8,
      paddingHorizontal: 4,
      ...Shadow.md,
    },
    side: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'space-around',
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 4,
      gap: 2,
      position: 'relative',
    },
    tabEmoji: {
      fontSize: 22,
      opacity: 0.45,
    },
    tabEmojiActive: {
      opacity: 1,
    },
    tabLabel: {
      fontSize: 9,
      fontWeight: '600',
      color: colors.textTertiary,
    },
    activeDot: {
      position: 'absolute',
      bottom: -2,
      width: 4,
      height: 4,
      borderRadius: 2,
    },
    centerWrapper: {
      width: 72,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -20,
    },
    addButton: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#2563EB',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4,
      shadowRadius: 10,
      elevation: 8,
    },
    addIcon: {
      color: '#FFFFFF',
      fontSize: 28,
      lineHeight: 32,
      fontWeight: '300',
      marginTop: Platform.OS === 'android' ? -2 : 0,
    },
  });
