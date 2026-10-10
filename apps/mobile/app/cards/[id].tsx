import { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Dimensions } from 'react-native';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, interestSurchargePct } from '@fiaka/shared';
import type { PaymentMethod } from '@fiaka/shared';

import { supabase } from '@/src/services/supabase';
import { InstallmentsService, type InstallmentPlanRow } from '@/src/services/installments.service';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { CreditCardFace, CARD_ASPECT_RATIO } from '@/src/components/ui/CreditCardFace';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, FontFamily, Shadow } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import { bankById } from '@/src/constants/banks';
import { BackLabel } from '@/src/components/ui/BackLabel';

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

// Mismo criterio que en Home: alto real de tarjeta ISO a partir del ancho
// disponible (pantalla menos el padding del contenido, Spacing[4] × 2).
const HERO_CARD_WIDTH = Dimensions.get('window').width - 32;
const HERO_CARD_HEIGHT = HERO_CARD_WIDTH / CARD_ASPECT_RATIO;

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CardDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();

  const [card, setCard] = useState<PaymentMethod | null>(null);
  const [plans, setPlans] = useState<InstallmentPlanRow[]>([]);
  const [monthTotal, setMonthTotal] = useState(0);
  // Fecha de vencimiento del próximo resumen con algo a pagar (null = nada pendiente).
  const [nextDue, setNextDue] = useState<string | null>(null);
  const [pendingDebt, setPendingDebt] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<InstallmentPlanRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const now = new Date();
  const currency = user?.moneda_preferida ?? 'ARS';

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data, error } = await supabase.from('payment_methods').select('*').eq('id', id).maybeSingle();
      if (error || !data) throw error ?? new Error('not found');
      setCard(data as PaymentMethod);

      const [planes, total, deuda] = await Promise.all([
        InstallmentsService.getForCard(id),
        InstallmentsService.getNextStatementTotal(id, todayISO()),
        InstallmentsService.getPendingDebt(id, todayISO()),
      ]);
      setPlans(planes);
      setMonthTotal(total.total);
      setNextDue(total.fecha);
      setPendingDebt(deuda);
    } catch {
      notifyError('No se pudo cargar la tarjeta');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function confirmDeletePlan() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await InstallmentsService.delete(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch {
      notifyError('No se pudo eliminar la compra');
    } finally {
      setIsDeleting(false);
    }
  }

  const s = styles(colors);

  if (isLoading) {
    return (
      <View style={[s.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <ScreenLoader />
      </View>
    );
  }
  if (!card) return null;

  const bank = bankById(card.banco);
  const accent = card.color ?? bank?.color ?? colors.primary;
  const limite = card.limite ? Number(card.limite) : null;
  const usadoPct = limite ? Math.min((pendingDebt / limite) * 100, 100) : null;
  const alertaPct = card.alerta_porcentaje ?? null;
  const enAlerta = usadoPct != null && alertaPct != null && usadoPct >= alertaPct;

  return (
    <View style={s.container}>
      <View style={[s.header, { paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Tarjeta</Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView contentContainerStyle={s.content}>
        {/* Tarjeta con el color del banco */}
        <CreditCardFace bank={bank} marca={card.marca} accent={accent} nombre={card.nombre} style={s.card} showDigits>
          <View style={s.cardFooter}>
            {card.dia_cierre != null && (
              <View>
                <Text style={s.cardLabel}>Cierra</Text>
                <Text style={s.cardValue}>día {card.dia_cierre}</Text>
              </View>
            )}
            {card.dia_vencimiento != null && (
              <View>
                <Text style={s.cardLabel}>Vence</Text>
                <Text style={s.cardValue}>día {card.dia_vencimiento}</Text>
              </View>
            )}
          </View>
        </CreditCardFace>

        {/* Resumen del mes */}
        <View style={[s.box, { borderColor: colors.border }]}>
          <Text style={[s.boxLabel, { color: colors.textTertiary }]}>
            PRÓXIMO RESUMEN{nextDue ? ` · ${MONTHS[Number(nextDue.slice(5, 7)) - 1]!.toUpperCase()}` : ''}
          </Text>
          <Text style={[s.boxAmount, { color: colors.textPrimary }]}>{formatCurrency(monthTotal, currency)}</Text>
          <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: 4 }]}>
            {nextDue
              ? `Vence el ${Number(nextDue.slice(8, 10))} de ${MONTHS[Number(nextDue.slice(5, 7)) - 1]!.toLowerCase()} · cuotas y consumos de ese resumen`
              : 'No tenés nada por pagar con esta tarjeta'}
          </Text>
        </View>

        {/* Deuda comprometida y límite */}
        <View style={[s.box, { borderColor: colors.border }]}>
          <Text style={[s.boxLabel, { color: colors.textTertiary }]}>DEUDA COMPROMETIDA</Text>
          <Text style={[s.boxAmount, { color: colors.textPrimary }]}>{formatCurrency(pendingDebt, currency)}</Text>
          <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: 4 }]}>
            Cuotas que todavía no vencieron
          </Text>

          {limite != null && usadoPct != null && (
            <View style={{ marginTop: Spacing[3] }}>
              <View style={[s.track, { backgroundColor: colors.border }]}>
                <View style={[s.fill, { width: `${usadoPct}%` as `${number}%`, backgroundColor: enAlerta ? colors.error : accent }]} />
              </View>
              <View style={s.limitRow}>
                <Text style={[Typography.caption, { color: enAlerta ? colors.error : colors.textSecondary }]}>
                  {usadoPct.toFixed(0)}% del límite
                </Text>
                <Text style={[Typography.caption, { color: colors.textTertiary }]}>
                  Límite {formatCurrency(limite, currency)}
                </Text>
              </View>
              {enAlerta && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                  <Ionicons name="warning-outline" size={13} color={colors.error} />
                  <Text style={[Typography.caption, { color: colors.error }]}>
                    Superaste el {alertaPct}% que configuraste
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Compras en cuotas */}
        <Text style={[s.sectionTitle, { color: colors.textTertiary }]}>COMPRAS EN CUOTAS</Text>

        {plans.length === 0 ? (
          <View style={[s.empty, { borderColor: colors.border }]}>
            <Ionicons name="card-outline" size={32} color={colors.textTertiary} />
            <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
              Todavía no cargaste compras en cuotas con esta tarjeta
            </Text>
          </View>
        ) : (
          plans.map((plan) => {
            const recargo = interestSurchargePct(
              Number(plan.monto_total),
              plan.sin_interes,
              plan.monto_final != null ? Number(plan.monto_final) : null,
            );
            const totalPagado = plan.sin_interes || plan.monto_final == null
              ? Number(plan.monto_total)
              : Number(plan.monto_final);
            const valorCuota = totalPagado / plan.cantidad_cuotas;

            return (
              <Pressable
                key={plan.id}
                style={[s.planCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => router.push(`/installment-plan/${plan.id}` as Parameters<typeof router.push>[0])}
              >
                <View style={s.planTop}>
                  <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                    {plan.descripcion ?? 'Compra en cuotas'}
                  </Text>
                  <Pressable onPress={() => setDeleteTarget(plan)} hitSlop={10}>
                    <Ionicons name="trash-outline" size={16} color={colors.expense} />
                  </Pressable>
                </View>

                <Text style={[s.planAmount, { color: colors.textPrimary }]}>
                  {plan.cantidad_cuotas} × {formatCurrency(valorCuota, currency)}
                </Text>

                <View style={s.planMeta}>
                  <View style={[s.tag, { backgroundColor: plan.sin_interes ? colors.incomeLight : colors.expenseLight }]}>
                    <Text style={[Typography.caption, { color: plan.sin_interes ? colors.income : colors.expense }]}>
                      {plan.sin_interes ? 'Sin interés' : 'Con interés'}
                    </Text>
                  </View>
                  {recargo != null && (
                    <Text style={[Typography.caption, { color: colors.expense }]}>
                      +{recargo.toFixed(0)}% sobre el precio de lista
                    </Text>
                  )}
                </View>

                <Text style={[Typography.caption, { color: colors.textTertiary }]}>
                  {`Total ${formatCurrency(totalPagado, currency)} · desde ${MONTHS[Number(plan.primera_cuota_fecha.slice(5, 7)) - 1]!.slice(0, 3)} ${plan.primera_cuota_fecha.slice(0, 4)}`}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <ConfirmDialog
        visible={!!deleteTarget}
        title="Eliminar compra en cuotas"
        message="Se eliminan también todas sus cuotas, incluidas las que ya pasaron. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        destructive
        loading={isDeleting}
        onConfirm={confirmDeletePlan}
        onCancel={() => setDeleteTarget(null)}
      />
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
    },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 60 },

    card: {
      borderRadius: 22,
      padding: Spacing[5],
      minHeight: HERO_CARD_HEIGHT,
      justifyContent: 'space-between',
      ...Shadow.lg,
    },
    cardFooter: { flexDirection: 'row', gap: Spacing[6], marginTop: Spacing[4] },
    cardLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontFamily: FontFamily.semiBold, letterSpacing: 0.8 },
    cardValue: { color: '#fff', fontSize: 17, fontFamily: FontFamily.bold },

    box: { borderWidth: 0.5, borderRadius: BorderRadius.lg, padding: Spacing[4], backgroundColor: colors.surface },
    boxLabel: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.1 },
    boxAmount: { fontSize: 28, fontFamily: FontFamily.bold, letterSpacing: -0.5, marginTop: 4 },

    track: { height: 6, borderRadius: 3, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 3 },
    limitRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },

    sectionTitle: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.2, marginTop: Spacing[2] },

    empty: { borderWidth: 0.5, borderRadius: BorderRadius.lg, padding: Spacing[6], alignItems: 'center', gap: Spacing[2] },

    planCard: { borderWidth: 0.5, borderRadius: BorderRadius.lg, padding: Spacing[4], gap: 6 },
    planTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    planAmount: { fontSize: 18, fontFamily: FontFamily.bold, letterSpacing: -0.3 },
    planMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexWrap: 'wrap' },
    tag: { paddingHorizontal: Spacing[2], paddingVertical: 2, borderRadius: BorderRadius.sm },
  });
