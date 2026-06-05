import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { supabase } from '@/src/services/supabase';

type TransactionDetail = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  es_recurrente: boolean;
  es_compartida: boolean;
  household_id: string | null;
  user_id: string;
  created_at: string;
  categories?: { nombre: string; color: string; icono: string } | null;
  payment_methods?: { nombre: string; tipo: string } | null;
};

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const [transaction, setTransaction] = useState<TransactionDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    loadTransaction();
  }, [id]);

  async function loadTransaction() {
    const { data, error } = await supabase
      .from('transactions')
      .select('*, categories(nombre, color, icono), payment_methods(nombre, icono)')
      .eq('id', id)
      .single();

    if (error) {
      Alert.alert('Error', 'No se pudo cargar la transacción');
      router.back();
      return;
    }

    setTransaction(data as TransactionDetail);
    setIsLoading(false);
  }

  async function handleDelete() {
    Alert.alert(
      'Eliminar transacción',
      'Se moverá a la papelera. Podés restaurarla dentro de 30 días.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await TransactionsService.softDelete(id!);
              await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              router.back();
            } catch {
              Alert.alert('Error', 'No se pudo eliminar la transacción');
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  }

  const s = styles(colors);

  if (isLoading) {
    return (
      <View style={s.loading}>
        <Spinner color={colors.primary} />
      </View>
    );
  }

  if (!transaction) return null;

  const isOwner = transaction.user_id === user?.id;
  const isIngreso = transaction.tipo === 'ingreso';
  const amountColor = isIngreso ? colors.income : colors.expense;

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={[s.header, { paddingTop: Spacing[2] }]}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <Text style={{ color: colors.primary, fontSize: 16 }}>← Volver</Text>
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
          Detalle
        </Text>
        {isOwner ? (
          <Pressable
            onPress={handleDelete}
            disabled={isDeleting}
            style={s.deleteBtn}
          >
            <Text style={[Typography.label, { color: colors.error }]}>Eliminar</Text>
          </Pressable>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={s.content}>
        {/* Amount card */}
        <View style={[s.amountCard, { backgroundColor: isIngreso ? colors.incomeLight : colors.expenseLight }]}>
          <Text style={[Typography.caption, { color: amountColor, marginBottom: Spacing[1] }]}>
            {isIngreso ? 'Ingreso' : 'Egreso'}
          </Text>
          <Text style={[Typography.amount, { color: amountColor }]}>
            {isIngreso ? '+' : '-'}{formatCurrency(transaction.monto, transaction.moneda as 'ARS')}
          </Text>
          {transaction.descripcion && (
            <Text style={[Typography.bodyMedium, { color: amountColor, marginTop: Spacing[2], opacity: 0.8 }]}>
              {transaction.descripcion}
            </Text>
          )}
        </View>

        {/* Detail rows */}
        <View style={[s.card, { backgroundColor: colors.surface }]}>
          <DetailRow
            label="Fecha"
            value={new Date(transaction.fecha).toLocaleDateString('es-AR', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
            colors={colors}
          />

          {transaction.categories && (
            <DetailRow
              label="Categoría"
              value={`${transaction.categories.icono} ${transaction.categories.nombre}`}
              colors={colors}
            />
          )}

          {transaction.payment_methods && (
            <DetailRow
              label="Método de pago"
              value={transaction.payment_methods.nombre}
              colors={colors}
            />
          )}

          <DetailRow
            label="Moneda"
            value={transaction.moneda}
            colors={colors}
          />

          {transaction.es_recurrente && (
            <DetailRow
              label="Recurrente"
              value="Sí — se repite automáticamente"
              colors={colors}
              isLast={!transaction.es_compartida}
            />
          )}

          {transaction.es_compartida && (
            <DetailRow
              label="Compartido con hogar"
              value="Sí"
              colors={colors}
              isLast
            />
          )}
        </View>

        <Text style={[Typography.caption, { color: colors.textTertiary, textAlign: 'center' }]}>
          Creado el{' '}
          {new Date(transaction.created_at).toLocaleDateString('es-AR', {
            day: 'numeric', month: 'short', year: 'numeric',
          })}
        </Text>
      </ScrollView>
    </View>
  );
}

function DetailRow({
  label,
  value,
  colors,
  isLast = false,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useTheme>['colors'];
  isLast?: boolean;
}) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingVertical: Spacing[3],
          borderBottomWidth: isLast ? 0 : 1,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[Typography.bodyMedium, { color: colors.textPrimary, maxWidth: '60%', textAlign: 'right' }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[3],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backBtn: { padding: Spacing[1] },
    deleteBtn: { padding: Spacing[1] },
    content: { padding: Spacing[4], gap: Spacing[4] },
    amountCard: {
      borderRadius: BorderRadius['2xl'],
      padding: Spacing[5],
      alignItems: 'center',
      ...Shadow.sm,
    },
    card: {
      borderRadius: BorderRadius.xl,
      paddingHorizontal: Spacing[4],
      ...Shadow.sm,
    },
  });
