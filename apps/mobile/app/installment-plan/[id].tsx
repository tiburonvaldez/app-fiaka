import { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, interestSurchargePct, today } from '@fiaka/shared';

import { supabase } from '@/src/services/supabase';
import { InstallmentsService } from '@/src/services/installments.service';
import { Spinner } from '@/src/components/ui/Spinner';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

type PlanDetail = {
  id: string;
  descripcion: string | null;
  monto_total: number;
  monto_final: number | null;
  cantidad_cuotas: number;
  sin_interes: boolean;
  tasa_cft: number | null;
  fecha_compra: string;
  categories: { nombre: string; icono: string } | null;
};

type Cuota = {
  id: string;
  monto: number;
  fecha: string;
  cuota_numero: number | null;
};

function monthLabel(fecha: string) {
  const [y, m] = fecha.slice(0, 7).split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${y}`;
}

export default function InstallmentPlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();

  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [cuotas, setCuotas] = useState<Cuota[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const currency = user?.moneda_preferida ?? 'ARS';
  const todayStr = today();

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [{ data: planData, error: planError }, cuotasData] = await Promise.all([
        supabase.from('installment_plans').select('*, categories(nombre, icono)').eq('id', id).maybeSingle(),
        InstallmentsService.getInstallments(id),
      ]);
      if (planError || !planData) throw planError ?? new Error('not found');
      setPlan(planData as PlanDetail);
      setCuotas(cuotasData as Cuota[]);
    } catch {
      notifyError('No se pudo cargar la compra');
      router.back();
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const s = styles(colors);

  if (isLoading || !plan) {
    return (
      <View style={[s.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <Spinner color={colors.primary} />
      </View>
    );
  }

  const totalPagado = plan.sin_interes || plan.monto_final == null ? Number(plan.monto_total) : Number(plan.monto_final);
  const valorCuota = totalPagado / plan.cantidad_cuotas;
  const recargo = interestSurchargePct(
    Number(plan.monto_total),
    plan.sin_interes,
    plan.monto_final != null ? Number(plan.monto_final) : null,
    plan.tasa_cft != null ? Number(plan.tasa_cft) : null,
    plan.cantidad_cuotas,
  );

  const proximaCuota = cuotas.find((c) => c.fecha >= todayStr) ?? null;

  return (
    <View style={s.container}>
      <View style={[s.header, { paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={{ fontSize: 16, color: colors.primary }}>← Volver</Text>
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]} numberOfLines={1}>
          {plan.categories?.icono ? `${plan.categories.icono} ` : ''}{plan.descripcion ?? 'Compra en cuotas'}
        </Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView contentContainerStyle={s.content}>
        <View style={[s.summaryBox, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[s.summaryLabel, { color: colors.textTertiary }]}>TOTAL DE LA COMPRA</Text>
          <Text style={[s.summaryAmount, { color: colors.textPrimary }]}>{formatCurrency(totalPagado, currency)}</Text>
          <View style={s.summaryMeta}>
            <View style={[s.tag, { backgroundColor: plan.sin_interes ? colors.incomeLight : colors.expenseLight }]}>
              <Text style={[Typography.caption, { color: plan.sin_interes ? colors.income : colors.expense }]}>
                {plan.sin_interes ? 'Sin interés' : 'Con interés'}
              </Text>
            </View>
            {recargo != null && (
              <Text style={[Typography.caption, { color: colors.expense }]}>+{recargo.toFixed(0)}% sobre el precio de lista</Text>
            )}
            {plan.tasa_cft != null && (
              <Text style={[Typography.caption, { color: colors.textTertiary }]}>CFT {Number(plan.tasa_cft).toFixed(1)}%</Text>
            )}
          </View>
        </View>

        <Text style={[s.sectionTitle, { color: colors.textTertiary }]}>
          CUOTAS ({plan.cantidad_cuotas})
        </Text>

        {cuotas.map((cuota) => {
          const numero = cuota.cuota_numero ?? 0;
          const esPasada = cuota.fecha < todayStr;
          const esProxima = proximaCuota?.id === cuota.id;
          const estadoLabel = esProxima ? 'Próxima' : esPasada ? 'Pagada' : 'Pendiente';
          const estadoColor = esProxima ? colors.warning : esPasada ? colors.textTertiary : colors.textSecondary;

          return (
            <Pressable
              key={cuota.id}
              style={[s.cuotaRow, { borderColor: colors.border, backgroundColor: colors.surface }]}
              onPress={() => router.push(`/transaction/${cuota.id}` as Parameters<typeof router.push>[0])}
            >
              <View style={[s.cuotaBadge, { backgroundColor: colors.surfaceElevated }]}>
                <Text style={[s.cuotaBadgeText, { color: colors.textPrimary }]}>{numero}/{plan.cantidad_cuotas}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>{monthLabel(cuota.fecha)}</Text>
                <Text style={[Typography.caption, { color: estadoColor }]}>{estadoLabel}</Text>
              </View>
              <Text style={[s.cuotaAmount, { color: colors.textPrimary }]}>{formatCurrency(Number(cuota.monto), currency)}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing[4],
      paddingBottom: Spacing[3],
      borderBottomWidth: 0.5,
      borderBottomColor: colors.border,
      gap: Spacing[2],
    },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 60 },

    summaryBox: { borderWidth: 0.5, borderRadius: BorderRadius.lg, padding: Spacing[4] },
    summaryLabel: { fontSize: 10, fontFamily: FontFamily.semiBold, letterSpacing: 1.1 },
    summaryAmount: { fontSize: 28, fontFamily: FontFamily.bold, letterSpacing: -0.5, marginTop: 4 },
    summaryMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexWrap: 'wrap', marginTop: Spacing[3] },
    tag: { paddingHorizontal: Spacing[2], paddingVertical: 2, borderRadius: BorderRadius.sm },

    sectionTitle: { fontSize: 10, fontFamily: FontFamily.semiBold, letterSpacing: 1.2, marginTop: Spacing[2] },

    cuotaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      borderWidth: 0.5,
      borderRadius: BorderRadius.lg,
      padding: Spacing[3],
    },
    cuotaBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.sm },
    cuotaBadgeText: { fontSize: 12, fontFamily: FontFamily.semiBold },
    cuotaAmount: { fontSize: 14, fontFamily: FontFamily.semiBold },
  });
