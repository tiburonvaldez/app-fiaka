import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  SectionList,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { formatCurrency } from '@fiaka/shared';

import { RecurringService, getRecurringStatus } from '@/src/services/recurring.service';
import type { RecurringTransaction } from '@/src/services/recurring.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { notifyError, notifySuccess } from '@/src/utils/notify';

type Section = { title: string; badge?: string; data: RecurringTransaction[] };

const FREQ_LABEL: Record<string, string> = {
  mensual: 'Mensual',
  anual: 'Anual',
};

const STATUS_LABEL = {
  overdue: { label: 'Vencida', color: 'error' },
  today: { label: 'Hoy', color: 'warning' },
  soon: { label: 'Próxima', color: 'primary' },
  upcoming: { label: 'Este mes', color: 'textTertiary' },
} as const;

export default function RecurringScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();

  const [transactions, setTransactions] = useState<RecurringTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processing, setProcessing] = useState<Set<string>>(new Set());
  const [processTarget, setProcessTarget] = useState<RecurringTransaction | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const data = await RecurringService.getAll(user.id);
      setTransactions(data);
    } catch {
      notifyError('No se pudieron cargar las transacciones recurrentes');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setIsLoading(true);
    load();
  }, [load]);

  function handleProcess(tx: RecurringTransaction) {
    setProcessTarget(tx);
  }

  async function confirmProcess() {
    if (!user || !processTarget) return;
    const tx = processTarget;
    setProcessTarget(null);
    setProcessing((prev) => new Set(prev).add(tx.id));
    try {
      await RecurringService.process(tx, user.id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      notifySuccess('La transacción fue registrada para hoy');
    } catch {
      notifyError('No se pudo registrar la transacción');
    } finally {
      setProcessing((prev) => {
        const next = new Set(prev);
        next.delete(tx.id);
        return next;
      });
    }
  }

  const today = new Date().getDate();

  // Agrupar: vencidas/hoy/próximas (≤7 días) | resto del mes | próximo mes
  const overdueTodaySoon = transactions.filter((t) => {
    const dia = t.recurrencia_config?.dia_del_mes ?? 0;
    return dia <= today + 7;
  });
  const restOfMonth = transactions.filter((t) => {
    const dia = t.recurrencia_config?.dia_del_mes ?? 0;
    return dia > today + 7 && dia <= 31;
  });

  const sections: Section[] = [];
  if (overdueTodaySoon.length > 0) {
    const urgentCount = overdueTodaySoon.filter(
      (t) => (t.recurrencia_config?.dia_del_mes ?? 0) <= today
    ).length;
    sections.push({
      title: 'Próximas (7 días)',
      badge: urgentCount > 0 ? `${urgentCount} pendiente${urgentCount > 1 ? 's' : ''}` : undefined,
      data: overdueTodaySoon,
    });
  }
  if (restOfMonth.length > 0) {
    sections.push({ title: 'Resto del mes', data: restOfMonth });
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={[s.header, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <Text style={{ color: colors.primary, fontSize: 16 }}>← Volver</Text>
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Recurrentes</Text>
        <View style={{ width: 60 }} />
      </View>

      {isLoading ? (
        <Spinner color={colors.primary} style={{ marginTop: 60 }} />
      ) : transactions.length === 0 ? (
        <View style={s.empty}>
          <Text style={{ fontSize: 52 }}>🔁</Text>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
            Sin transacciones recurrentes
          </Text>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
            Al crear una transacción, activá la opción "Recurrente" para que aparezca acá
          </Text>
          <Pressable
            style={[s.newBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/transaction/new' as Parameters<typeof router.push>[0])}
          >
            <Text style={[Typography.label, { color: '#fff' }]}>+ Nueva transacción</Text>
          </Pressable>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View style={s.sectionHeader}>
              <Text style={[Typography.label, { color: colors.textTertiary, letterSpacing: 0.3 }]}>
                {section.title.toUpperCase()}
              </Text>
              {section.badge && (
                <View style={[s.badge, { backgroundColor: colors.errorLight }]}>
                  <Text style={[Typography.caption, { color: colors.error }]}>{section.badge}</Text>
                </View>
              )}
            </View>
          )}
          ItemSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
          SectionSeparatorComponent={() => <View style={{ height: Spacing[3] }} />}
          renderItem={({ item }) => {
            const dia = item.recurrencia_config?.dia_del_mes ?? 1;
            const freq = item.recurrencia_config?.frecuencia ?? 'mensual';
            const status = getRecurringStatus(dia);
            const statusInfo = STATUS_LABEL[status];
            const statusColor = colors[statusInfo.color as keyof typeof colors] as string;
            const isIngreso = item.tipo === 'ingreso';
            const isProcessing = processing.has(item.id);
            const isPastDue = status === 'overdue' || status === 'today';

            return (
              <View style={[s.card, { backgroundColor: colors.surface }]}>
                <View style={[s.icon, { backgroundColor: isIngreso ? colors.incomeLight : colors.expenseLight }]}>
                  <Text style={{ fontSize: 20 }}>
                    {item.categories?.icono ?? (isIngreso ? '💰' : '💸')}
                  </Text>
                </View>

                <View style={s.info}>
                  <View style={s.topRow}>
                    <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                      {item.descripcion ?? item.categories?.nombre ?? 'Sin descripción'}
                    </Text>
                    <Text style={[Typography.amountSmall, { color: isIngreso ? colors.income : colors.expense }]}>
                      {isIngreso ? '+' : '-'}{formatCurrency(item.monto, item.moneda as Parameters<typeof formatCurrency>[1])}
                    </Text>
                  </View>

                  <View style={s.metaRow}>
                    {item.categories && (
                      <View style={[s.catBadge, { backgroundColor: item.categories.color + '20' }]}>
                        <Text style={[Typography.caption, { color: item.categories.color }]}>
                          {item.categories.nombre}
                        </Text>
                      </View>
                    )}
                    <View style={[s.statusBadge, { backgroundColor: statusColor + '20' }]}>
                      <Text style={[Typography.caption, { color: statusColor }]}>
                        {statusInfo.label}
                      </Text>
                    </View>
                  </View>

                  {/* En su propia línea a propósito: cuando compartía fila con las
                      dos etiquetas, el texto se aplastaba y el número del día quedaba
                      recortado ("Mensual · día" sin número). Acá tiene el ancho entero. */}
                  <Text style={[Typography.caption, { color: colors.textTertiary }]}>
                    {`🔁 ${FREQ_LABEL[freq]} · día ${dia}`}
                  </Text>

                  {isPastDue && (
                    <Pressable
                      style={[s.processBtn, { backgroundColor: isIngreso ? colors.incomeLight : colors.primary + '15', borderColor: isIngreso ? colors.income : colors.primary }]}
                      onPress={() => handleProcess(item)}
                      disabled={isProcessing}
                    >
                      {isProcessing ? (
                        <Spinner color={colors.primary} />
                      ) : (
                        <Text style={[Typography.label, { color: isIngreso ? colors.income : colors.primary }]}>
                          ✓ Registrar pago
                        </Text>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      <ConfirmDialog
        visible={!!processTarget}
        title="Registrar pago"
        message={processTarget ? `¿Registrar "${processTarget.descripcion ?? processTarget.categories?.nombre ?? 'esta transacción'}" por ${formatCurrency(processTarget.monto, processTarget.moneda as Parameters<typeof formatCurrency>[1])} para hoy?` : ''}
        confirmLabel="Registrar"
        onConfirm={confirmProcess}
        onCancel={() => setProcessTarget(null)}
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
      paddingVertical: Spacing[3],
      borderBottomWidth: 1,
    },
    backBtn: { padding: Spacing[1] },

    list: { padding: Spacing[4], paddingBottom: 40 },

    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[2],
      marginBottom: Spacing[2],
    },
    badge: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
      borderRadius: BorderRadius.full,
    },

    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing[4],
      padding: Spacing[6],
    },
    newBtn: {
      paddingHorizontal: Spacing[5],
      paddingVertical: Spacing[3],
      borderRadius: BorderRadius.full,
    },

    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
      ...Shadow.sm,
    },
    icon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    info: { flex: 1, gap: Spacing[2] },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexWrap: 'wrap' },
    catBadge: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
      borderRadius: BorderRadius.sm,
    },
    statusBadge: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
      borderRadius: BorderRadius.sm,
    },
    processBtn: {
      alignItems: 'center',
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      marginTop: Spacing[1],
    },
  });

