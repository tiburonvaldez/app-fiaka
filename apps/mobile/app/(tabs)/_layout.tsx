import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

import { Slot, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomTabBar } from '@/src/components/layout/CustomTabBar';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing } from '@/src/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { isHouseholdContext, setHouseholdContext, currentHousehold } = useHouseholdStore();

  function handleAddPress() {
    router.push('/transaction/new');
  }

  const s = styles(colors, insets.top);

  return (
    <View style={s.root}>
      {/* Header global */}
      <View style={s.header}>
        <TouchableOpacity
          style={s.menuBtn}
          onPress={() => setSidebarOpen(true)}
          hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
        >
          <Text style={{ fontSize: 18, color: colors.textPrimary }}>☰</Text>
        </TouchableOpacity>

        <Text style={[Typography.headingMedium, { color: colors.primary }]}>Fiaka</Text>

        {/* Switch Personal / Hogar */}
        {currentHousehold ? (
          <View style={s.contextSwitch}>
            <TouchableOpacity
              style={[s.contextBtn, !isHouseholdContext && { backgroundColor: colors.primary }]}
              onPress={() => setHouseholdContext(false)}
            >
              <Text style={[s.contextLabel, !isHouseholdContext && { color: '#fff' }]}>Yo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.contextBtn, isHouseholdContext && { backgroundColor: colors.primary }]}
              onPress={() => setHouseholdContext(true)}
            >
              <Text style={[s.contextLabel, isHouseholdContext && { color: '#fff' }]}>Hogar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      {/* Contenido de la pantalla activa */}
      <View style={s.content}>
        <Slot />
      </View>

      {/* Tab bar inferior custom */}
      <CustomTabBar onPressAdd={handleAddPress} />

      {/* Sidebar secundario */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors'], topInset: number) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      paddingHorizontal: Spacing[4],
      paddingTop: topInset + 8,
      paddingBottom: Spacing[3],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    menuBtn: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      flex: 1,
    },
    contextSwitch: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 20,
      padding: 3,
      gap: 2,
    },
    contextBtn: {
      paddingHorizontal: Spacing[3],
      paddingVertical: 5,
      borderRadius: 16,
    },
    contextLabel: {
      ...Typography.label,
      color: colors.textSecondary,
    },
  });
