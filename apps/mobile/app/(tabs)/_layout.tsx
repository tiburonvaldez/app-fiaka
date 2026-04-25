import { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Text } from 'react-native';

import { Slot } from 'expo-router';

import { Sidebar } from '@/src/components/layout/Sidebar';
import { useTheme } from '@/src/hooks/useTheme';
import { Spacing } from '@/src/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={styles.menuButton}
          onPress={() => setSidebarOpen(true)}
          hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
        >
          <Text style={{ fontSize: 20 }}>☰</Text>
        </TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.primary }}>Fiaka</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.content}>
        <Slot />
      </View>

      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[4],
    paddingTop: 52,
    paddingBottom: Spacing[3],
    borderBottomWidth: 1,
  },
  menuButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flex: 1 },
});
