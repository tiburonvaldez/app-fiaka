import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';

import { useRouter } from 'expo-router';

import { formatCurrency, getCurrentMonthRange } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

type MonthSummary = {
  totalIngresos: number;
  totalEgresos: number;
  balance: number;
};

type RecentTransaction = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  categoria_id: string;
};

export default function HomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const [summary, setSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [recentTransactions, setRecentTransactions] = useState<RecentTransaction[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const now = new Date();

  async function loadData() {
    if (!user) return;
    try {
      const [summaryData, recent] = await Promise.all([
        TransactionsService.getMonthSummary(user.id, now.getFullYear(), now.getMonth() + 1),
        TransactionsService.getPersonal(user.id, { ...getCurrentMonthRange(), limit: 5 }),
      ]);
      setSummary(summaryData);
      setRecentTransactions(recent as RecentTransaction[]);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los datos');
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  }

  useEffect(() => { loadData(); }, [user]);

  const s = styles(colors);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
    >
      <View style={s.balanceCard}>
        <Text style={[Typography.bodySmall, { color: 'rgba(255,255,255,0.8)' }]}>
          Balance del mes
        </Text>
        <Text style={[Typography.amount, { color: '#FFFFFF', marginVertical: Spacing[2] }]}>
          {formatCurrency(summary.balance, 'ARS')}
        </Text>
        <View style={s.balanceRow}>
          <View style={s.balanceItem}>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>Ingresos</Text>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>
              {formatCurrency(summary.totalIngresos, 'ARS')}
            </Text>
          </View>
          <View style={s.balanceDivider} />
          <View style={s.balanceItem}>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>Egresos</Text>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>
              {formatCurrency(summary.totalEgresos, 'ARS')}
            </Text>
          </View>
        </View>
      </View>

      <View style={s.quickActions}>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[3] }]}>
          Acceso rápido
        </Text>
        <View style={s.quickGrid}>
          {[
            { label: 'Ingreso', emoji: '💰', color: colors.income, route: '/transaction/new?tipo=ingreso' },
            { label: 'Egreso', emoji: '💸', color: colors.expense, route: '/transaction/new?tipo=egreso' },
            { label: 'Escanear', emoji: '📷', color: colors.primary, route: '/transaction/new?scan=true' },
            { label: 'Ver hogar', emoji: '🏠', color: '#FF9800', route: '/(tabs)/hogar' },
          ].map((action) => (
            <TouchableOpacity
              key={action.label}
              style={[s.quickCard, { backgroundColor: action.color + '15', borderColor: action.color + '30' }]}
              onPress={() => router.push(action.route as Parameters<typeof router.push>[0])}
              activeOpacity={0.7}
            >
              <Text style={{ fontSize: 28 }}>{action.emoji}</Text>
              <Text style={[Typography.label, { color: action.color, marginTop: 4 }]}>
                {action.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {recentTransactions.length > 0 && (
        <View style={s.recentSection}>
          <View style={s.sectionHeader}>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Últimos movimientos
            </Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/personal')}>
              <Text style={[Typography.bodySmall, { color: colors.primary }]}>Ver todos</Text>
            </TouchableOpacity>
          </View>

          {recentTransactions.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[s.transactionRow, { backgroundColor: colors.surface }]}
              onPress={() => router.push(`/transaction/${t.id}` as Parameters<typeof router.push>[0])}
              activeOpacity={0.7}
            >
              <View style={[s.transactionIcon, {
                backgroundColor: t.tipo === 'ingreso' ? colors.incomeLight : colors.expenseLight,
              }]}>
                <Text style={{ fontSize: 18 }}>{t.tipo === 'ingreso' ? '💰' : '💸'}</Text>
              </View>
              <View style={s.transactionInfo}>
                <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                  {t.descripcion ?? 'Sin descripción'}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {new Date(t.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                </Text>
              </View>
              <Text style={[Typography.amountSmall, {
                color: t.tipo === 'ingreso' ? colors.income : colors.expense,
              }]}>
                {t.tipo === 'egreso' ? '-' : '+'}{formatCurrency(t.monto, 'ARS')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[5] },
    balanceCard: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius['2xl'],
      padding: Spacing[5],
      ...Shadow.lg,
    },
    balanceRow: {
      flexDirection: 'row',
      marginTop: Spacing[3],
      paddingTop: Spacing[3],
      borderTopWidth: 1,
      borderTopColor: 'rgba(255,255,255,0.2)',
    },
    balanceItem: { flex: 1, alignItems: 'center', gap: 2 },
    balanceDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
    quickActions: {},
    quickGrid: { flexDirection: 'row', gap: Spacing[3] },
    quickCard: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      minHeight: 80,
    },
    recentSection: { gap: Spacing[3] },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    transactionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
      ...Shadow.sm,
    },
    transactionIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    transactionInfo: { flex: 1 },
  });
