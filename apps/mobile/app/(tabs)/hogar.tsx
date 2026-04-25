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

import * as Haptics from 'expo-haptics';

import { formatCurrency } from '@fiaka/shared';

import { HouseholdService } from '@/src/services/household.service';
import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import type { Debt } from '@fiaka/shared';

export default function HogarScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const [debts, setDebts] = useState<(Debt & { deudor: { nombre: string }; acreedor: { nombre: string } })[]>([]);
  const [householdTransactions, setHouseholdTransactions] = useState<Array<{ monto: number; tipo: string; descripcion: string | null; fecha: string; id: string }>>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function loadData() {
    if (!currentHousehold) return;
    try {
      const [debtsData, transactionsData] = await Promise.all([
        HouseholdService.getDebts(currentHousehold.id),
        TransactionsService.getHousehold(currentHousehold.id, {}),
      ]);
      setDebts(debtsData as typeof debts);
      setHouseholdTransactions(transactionsData as typeof householdTransactions);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los datos del hogar');
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  }

  async function handleMarkDebtPaid(debtId: string) {
    try {
      await HouseholdService.markDebtPaid(debtId);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await loadData();
    } catch {
      Alert.alert('Error', 'No se pudo marcar la deuda como saldada');
    }
  }

  useEffect(() => { loadData(); }, [currentHousehold]);

  const s = styles(colors);

  if (!currentHousehold) {
    return (
      <View style={s.empty}>
        <Text style={{ fontSize: 48 }}>🏠</Text>
        <Text style={[Typography.headingMedium, { color: colors.textPrimary, textAlign: 'center' }]}>
          No tenés un hogar todavía
        </Text>
        <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
          Creá o unite a un hogar desde los ajustes
        </Text>
        <TouchableOpacity
          style={[s.button, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/(tabs)/ajustes' as Parameters<typeof router.push>[0])}
        >
          <Text style={[Typography.headingSmall, { color: '#fff' }]}>Configurar hogar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
    >
      <View style={[s.householdCard, { backgroundColor: colors.primary }]}>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>Hogar</Text>
        <Text style={[Typography.headingLarge, { color: '#fff' }]}>{currentHousehold.nombre}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 }}>
          Código: {currentHousehold.codigo_invitacion}
        </Text>
      </View>

      {debts.length > 0 && (
        <View style={s.section}>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[3] }]}>
            Deudas internas
          </Text>
          {debts.map((debt) => (
            <View key={debt.id} style={[s.debtCard, { backgroundColor: colors.surface }]}>
              <View style={s.debtInfo}>
                <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
                  <Text style={{ fontWeight: '700' }}>{debt.deudor.nombre}</Text>
                  {' le debe a '}
                  <Text style={{ fontWeight: '700' }}>{debt.acreedor.nombre}</Text>
                </Text>
                <Text style={[Typography.amountSmall, { color: colors.expense }]}>
                  {formatCurrency(debt.monto, 'ARS')}
                </Text>
              </View>
              {(debt.deudor_user_id === user?.id || debt.acreedor_user_id === user?.id) && (
                <TouchableOpacity
                  style={[s.payButton, { backgroundColor: colors.successLight }]}
                  onPress={() => handleMarkDebtPaid(debt.id)}
                >
                  <Text style={[Typography.label, { color: colors.success }]}>✓ Saldar</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      )}

      <View style={s.section}>
        <View style={s.sectionHeader}>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
            Gastos del hogar
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/transaction/new?compartida=true' as Parameters<typeof router.push>[0])}
          >
            <Text style={[Typography.label, { color: colors.primary }]}>+ Agregar</Text>
          </TouchableOpacity>
        </View>

        {householdTransactions.slice(0, 10).map((t) => (
          <TouchableOpacity
            key={t.id}
            style={[s.transactionRow, { backgroundColor: colors.surface }]}
            onPress={() => router.push(`/transaction/${t.id}` as Parameters<typeof router.push>[0])}
          >
            <View style={[s.iconContainer, { backgroundColor: colors.expenseLight }]}>
              <Text style={{ fontSize: 18 }}>🏠</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                {t.descripcion ?? 'Sin descripción'}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {new Date(t.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
              </Text>
            </View>
            <Text style={[Typography.amountSmall, { color: t.tipo === 'ingreso' ? colors.income : colors.expense }]}>
              {formatCurrency(t.monto, 'ARS')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[5] },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing[4], padding: Spacing[6] },
    button: { padding: Spacing[4], borderRadius: BorderRadius.md, paddingHorizontal: Spacing[6] },
    householdCard: { borderRadius: BorderRadius['2xl'], padding: Spacing[5], ...Shadow.lg },
    section: { gap: Spacing[2] },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing[2] },
    debtCard: {
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      gap: Spacing[3],
      ...Shadow.sm,
    },
    debtInfo: { gap: Spacing[1] },
    payButton: {
      alignSelf: 'flex-start',
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
    },
    transactionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
      marginBottom: Spacing[2],
    },
    iconContainer: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  });
