import { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';

import * as Haptics from 'expo-haptics';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import type { Transaction } from '@fiaka/shared';

export default function PapeleraScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function loadTrash() {
    if (!user) return;
    const data = await TransactionsService.getTrash(user.id);
    setTransactions(data as Transaction[]);
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadTrash();
    setIsRefreshing(false);
  }

  async function handleRestore(id: string) {
    try {
      await TransactionsService.restore(id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTransactions((prev) => prev.filter((t) => t.id !== id));
    } catch {
      Alert.alert('Error', 'No se pudo restaurar la transacción');
    }
  }

  function getDaysLeft(deletedAt: string) {
    const deleted = new Date(deletedAt);
    const expires = new Date(deleted.getTime() + 30 * 24 * 60 * 60 * 1000);
    const diff = Math.ceil((expires.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return diff;
  }

  useEffect(() => { loadTrash(); }, [user]);

  const s = styles(colors);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Papelera</Text>
        <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
          Las transacciones se eliminan definitivamente a los 30 días
        </Text>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        ListEmptyComponent={
          <View style={s.empty}>
            <Text style={{ fontSize: 48 }}>🗑️</Text>
            <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
              La papelera está vacía
            </Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
        renderItem={({ item }) => {
          const daysLeft = item.deleted_at ? getDaysLeft(item.deleted_at) : 30;
          return (
            <View style={[s.row, { backgroundColor: colors.surface }]}>
              <View style={[s.icon, { backgroundColor: item.tipo === 'ingreso' ? colors.incomeLight : colors.expenseLight }]}>
                <Text style={{ fontSize: 18 }}>{item.tipo === 'ingreso' ? '💰' : '💸'}</Text>
              </View>
              <View style={s.info}>
                <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.descripcion ?? 'Sin descripción'}
                </Text>
                <Text style={[Typography.caption, { color: daysLeft <= 7 ? colors.error : colors.textTertiary }]}>
                  Expira en {daysLeft} {daysLeft === 1 ? 'día' : 'días'}
                </Text>
              </View>
              <View style={s.right}>
                <Text style={[Typography.amountSmall, { color: item.tipo === 'ingreso' ? colors.income : colors.expense }]}>
                  {formatCurrency(item.monto, 'ARS')}
                </Text>
                <TouchableOpacity
                  style={[s.restoreBtn, { backgroundColor: colors.primaryLight }]}
                  onPress={() => handleRestore(item.id)}
                >
                  <Text style={[Typography.caption, { color: colors.primary }]}>Restaurar</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { padding: Spacing[4], gap: Spacing[1] },
    list: { padding: Spacing[4], paddingTop: 0, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingTop: 80, gap: Spacing[3] },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
    },
    icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    info: { flex: 1, gap: 2 },
    right: { alignItems: 'flex-end', gap: Spacing[1] },
    restoreBtn: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 4,
      borderRadius: BorderRadius.full,
    },
  });
