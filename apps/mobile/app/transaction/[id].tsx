import { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Spacing } from '@/src/theme';
import { supabase } from '@/src/services/supabase';
import { notifyError } from '@/src/utils/notify';
import { haptic } from '@/src/utils/haptics';

const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const DAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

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
  cuota_numero?: number | null;
  installment_plans?: { cantidad_cuotas: number; monto_total: number; sin_interes: boolean } | null;
};

function parseLocalDate(dateStr: string): { dayName: string; day: number; month: string; year: number } {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  return {
    dayName: DAYS_LONG[date.getDay()] ?? '',
    day: d!,
    month: MONTHS_LONG[m! - 1] ?? '',
    year: y!,
  };
}

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const [transaction, setTransaction] = useState<TransactionDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (id) loadTransaction();
    }, [id])
  );

  async function loadTransaction() {
    const { data, error } = await supabase
      .from('transactions')
      .select('*, categories(nombre, color, icono), payment_methods(nombre, tipo), installment_plans(cantidad_cuotas, monto_total, sin_interes)')
      .eq('id', id)
      .maybeSingle();

    if (error || !data) {
      notifyError('No se pudo cargar la transacción');
      router.back();
      return;
    }

    setTransaction(data as TransactionDetail);
    setIsLoading(false);
  }

  function handleDelete() {
    setShowDeleteConfirm(true);
  }

  async function confirmDelete() {
    setIsDeleting(true);
    try {
      await TransactionsService.softDelete(id!);
      await haptic.success();
      router.back();
    } catch {
      notifyError('No se pudo eliminar la transacción');
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  }

  const s = styles(colors);

  if (isLoading) {
    return (
      <View style={s.loading}>
        <ScreenLoader />
      </View>
    );
  }

  if (!transaction) return null;

  const isOwner = transaction.user_id === user?.id;
  const isIngreso = transaction.tipo === 'ingreso';
  const amountColor = isIngreso ? colors.income : colors.expense;
  const parsed = parseLocalDate(transaction.fecha);
  const fechaLabel = `${parsed.dayName} ${parsed.day} de ${parsed.month} de ${parsed.year}`;

  const [cy, cm, cd] = transaction.created_at.slice(0, 10).split('-').map(Number);
  const createdLabel = `${cd} ${MONTHS_LONG[cm! - 1]} ${cy}`;

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <View style={[s.header, { borderBottomColor: colors.border, paddingTop: insets.top + 24 }]}>
        {/* Costados del mismo ancho (dos íconos) para que "Detalle" quede centrado. */}
        <View style={{ width: 76 }}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.5 }]}
          hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
        >
          <Ionicons name="close" size={20} color={colors.textSecondary} />
        </Pressable>
        </View>

        <Text style={[s.headerTitle, { color: colors.textPrimary }]}>Detalle</Text>

        {isOwner ? (
          <View style={{ flexDirection: 'row', gap: 4, width: 76 }}>
            <Pressable
              onPress={() => router.push(`/transaction/new?id=${transaction.id}` as Parameters<typeof router.push>[0])}
              style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.5 }]}
              hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Editar"
            >
              <Ionicons name="create-outline" size={19} color={colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={handleDelete}
              disabled={isDeleting}
              style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.5 }]}
              hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
            >
              {isDeleting
                ? <Spinner color={colors.expense} />
                : <Ionicons name="trash-outline" size={18} color={colors.expense} />
              }
            </Pressable>
          </View>
        ) : (
          <View style={{ width: 76 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {/* ── Amount hero ────────────────────────────────────────────────── */}
        <View style={s.hero}>
          <Text style={[s.heroOverline, { color: colors.textTertiary }]}>
            {isIngreso ? 'INGRESO' : 'EGRESO'}
          </Text>
          <Text style={[s.heroAmount, { color: amountColor }]}>
            {isIngreso ? '+' : '−'}{formatCurrency(transaction.monto, transaction.moneda as 'ARS')}
          </Text>
          {transaction.descripcion && (
            <Text style={[s.heroDesc, { color: colors.subText }]}>
              {transaction.descripcion}
            </Text>
          )}
        </View>

        {/* hairline */}
        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Detail rows ────────────────────────────────────────────────── */}
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <DetailRow label="Fecha" value={fechaLabel} colors={colors} />

          {transaction.categories && (
            <DetailRow
              label="Categoría"
              value={transaction.categories.nombre}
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

          {transaction.cuota_numero != null && transaction.installment_plans && (
            <>
              <DetailRow
                label="Cuota"
                value={`${transaction.cuota_numero} de ${transaction.installment_plans.cantidad_cuotas}`}
                colors={colors}
              />
              <DetailRow
                label="Total de la compra"
                value={`${formatCurrency(Number(transaction.installment_plans.monto_total), transaction.moneda as 'ARS')}${transaction.installment_plans.sin_interes ? ' · sin interés' : ' · con interés'}`}
                colors={colors}
              />
            </>
          )}

          <DetailRow label="Moneda" value={transaction.moneda} colors={colors} />

          {transaction.es_recurrente && (
            <DetailRow
              label="Recurrente"
              value="Sí — se repite automáticamente"
              colors={colors}
            />
          )}

          <DetailRow
            label="Tipo"
            value={transaction.es_compartida ? 'Hogar' : 'Personal'}
            colors={colors}
            isLast
          />
        </View>

        {/* ── Created at ─────────────────────────────────────────────────── */}
        <Text style={[s.createdAt, { color: colors.textTertiary }]}>
          Registrado el {createdLabel}
        </Text>
      </ScrollView>

      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Eliminar transacción"
        message="Se moverá a la papelera. Podés restaurarla dentro de 30 días."
        confirmLabel="Eliminar"
        destructive
        loading={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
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
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 0.5,
        borderBottomColor: colors.border,
      }}
    >
      <Text style={{ fontSize: 13, fontFamily: FontFamily.regular, color: colors.textSecondary }}>
        {label}
      </Text>
      <Text style={{ fontSize: 13, fontFamily: FontFamily.medium, color: colors.textPrimary, maxWidth: '60%', textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1 },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    // Handle
    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderBottomWidth: 0.5,
    },
    iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 15, fontFamily: FontFamily.semiBold },

    // Content
    content: { paddingBottom: 40 },

    // Hero
    hero: {
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 32,
      gap: 8,
    },
    heroOverline: {
      fontSize: 12,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },
    heroAmount: {
      fontSize: 44,
      fontFamily: FontFamily.bold,
      letterSpacing: -1,
    },
    heroDesc: {
      fontSize: 14,
      fontFamily: FontFamily.regular,
      textAlign: 'center',
      marginTop: 4,
    },

    hairline: { height: 0.5, marginHorizontal: 0 },

    // Detail card
    card: {
      marginHorizontal: 20,
      marginTop: 20,
      borderRadius: 6,
      borderWidth: 0.5,
      paddingHorizontal: 16,
    },

    // Created at
    createdAt: {
      fontSize: 12,
      fontFamily: FontFamily.regular,
      textAlign: 'center',
      marginTop: Spacing[4],
    },
  });
