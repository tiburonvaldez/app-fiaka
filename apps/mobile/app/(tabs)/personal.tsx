import { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  TextInput,
} from 'react-native';

import { useRouter } from 'expo-router';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import type { Transaction } from '@fiaka/shared';

type Filter = 'todos' | 'ingresos' | 'egresos';

export default function PersonalScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function loadTransactions() {
    if (!user) return;
    const data = await TransactionsService.getPersonal(user.id);
    setTransactions(data as Transaction[]);
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadTransactions();
    setIsRefreshing(false);
  }

  useEffect(() => { loadTransactions(); }, [user]);

  const filtered = transactions.filter((t) => {
    if (filter !== 'todos' && t.tipo !== filter.slice(0, -1)) return false;
    if (searchQuery && !t.descripcion?.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const s = styles(colors);

  return (
    <View style={s.container}>
      <View style={s.searchBar}>
        <TextInput
          style={s.searchInput}
          placeholder="Buscar transacciones..."
          placeholderTextColor={colors.textTertiary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        <TouchableOpacity
          style={s.aiSearch}
          onPress={() => router.push('/historial' as Parameters<typeof router.push>[0])}
        >
          <Text style={[Typography.label, { color: colors.primary }]}>✨ IA</Text>
        </TouchableOpacity>
      </View>

      <View style={s.filters}>
        {(['todos', 'ingresos', 'egresos'] as Filter[]).map((f) => (
          <TouchableOpacity
            key={f}
            style={[s.filterBtn, filter === f && { backgroundColor: colors.primary }]}
            onPress={() => setFilter(f)}
          >
            <Text
              style={[Typography.label, { color: filter === f ? '#fff' : colors.textSecondary }]}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        contentContainerStyle={s.list}
        ItemSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
        ListEmptyComponent={
          <View style={s.empty}>
            <Text style={{ fontSize: 48 }}>📭</Text>
            <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
              Sin movimientos todavía
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[s.transactionRow, { backgroundColor: colors.surface }]}
            onPress={() => router.push(`/transaction/${item.id}` as Parameters<typeof router.push>[0])}
            activeOpacity={0.7}
          >
            <View style={[s.iconContainer, {
              backgroundColor: item.tipo === 'ingreso' ? colors.incomeLight : colors.expenseLight,
            }]}>
              <Text style={{ fontSize: 20 }}>{item.tipo === 'ingreso' ? '💰' : '💸'}</Text>
            </View>
            <View style={s.transactionInfo}>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                {item.descripcion ?? 'Sin descripción'}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {new Date(item.fecha).toLocaleDateString('es-AR', {
                  day: 'numeric', month: 'short', year: 'numeric',
                })}
              </Text>
            </View>
            <Text style={[Typography.amountSmall, {
              color: item.tipo === 'ingreso' ? colors.income : colors.expense,
            }]}>
              {item.tipo === 'egreso' ? '-' : '+'}{formatCurrency(item.monto, 'ARS')}
            </Text>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity
        style={[s.fab, { backgroundColor: colors.primary }]}
        onPress={() => router.push('/transaction/new' as Parameters<typeof router.push>[0])}
        activeOpacity={0.8}
      >
        <Text style={{ color: '#fff', fontSize: 28, lineHeight: 32 }}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    searchBar: {
      flexDirection: 'row',
      margin: Spacing[4],
      gap: Spacing[2],
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.md,
      padding: Spacing[3],
      borderWidth: 1,
      borderColor: colors.border,
      ...Typography.bodyMedium,
      color: colors.textPrimary,
    },
    aiSearch: {
      backgroundColor: colors.primaryLight,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[3],
      justifyContent: 'center',
    },
    filters: {
      flexDirection: 'row',
      paddingHorizontal: Spacing[4],
      gap: Spacing[2],
      marginBottom: Spacing[3],
    },
    filterBtn: {
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    list: { paddingHorizontal: Spacing[4], paddingBottom: 100 },
    empty: { alignItems: 'center', paddingTop: 80, gap: Spacing[3] },
    transactionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
    },
    iconContainer: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    transactionInfo: { flex: 1 },
    fab: {
      position: 'absolute',
      bottom: Spacing[6],
      right: Spacing[4],
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 6,
    },
  });
