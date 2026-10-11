import { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';

import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { RecurringTemplateModal } from '@/src/components/recurring/RecurringTemplateModal';
import { RecurringService, type RecurringTemplateRow, type OccurrenceRow } from '@/src/services/recurring.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow, FontSize, FontFamily } from '@/src/theme';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import { BackLabel } from '@/src/components/ui/BackLabel';

const FREQ_LABEL: Record<string, string> = { mensual: 'Mensual', anual: 'Anual' };
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function formatPeriodo(periodo: string): string {
  const [y, m] = periodo.split('-');
  const mes = MONTHS_SHORT[Number(m) - 1] ?? '';
  return `${mes} ${y}`;
}

export default function RecurringScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold, isHouseholdContext, setHouseholdContext } = useHouseholdStore();

  const [templates, setTemplates] = useState<RecurringTemplateRow[]>([]);
  const [history, setHistory] = useState<OccurrenceRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<RecurringTemplateRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ id: string; label: string } | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);

  const isAdmin = isHouseholdContext ? currentHousehold?.admin_user_id === user?.id : true;
  const currency = user?.moneda_preferida ?? 'ARS';
  const contextUserId = isHouseholdContext ? null : (user?.id ?? null);
  const contextHouseholdId = isHouseholdContext ? (currentHousehold?.id ?? null) : null;

  const load = useCallback(async () => {
    if (!user) { setIsLoading(false); return; }
    if (isHouseholdContext && !currentHousehold) { setIsLoading(false); setTemplates([]); setHistory([]); return; }
    try {
      const [tpls, hist] = await Promise.all([
        RecurringService.getTemplates(contextUserId, contextHouseholdId),
        RecurringService.getHistory(contextUserId, contextHouseholdId),
      ]);
      setTemplates(tpls);
      setHistory(hist);
    } catch {
      notifyError('No se pudieron cargar las recurrentes');
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, currentHousehold, isHouseholdContext]);

  useEffect(() => { setIsLoading(true); load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  function openCreateModal() {
    setEditingTemplate(null);
    setShowModal(true);
  }

  function openEditModal(tpl: RecurringTemplateRow) {
    setEditingTemplate(tpl);
    setShowModal(true);
  }

  function handleArchive(tpl: RecurringTemplateRow) {
    setArchiveTarget({ id: tpl.id, label: tpl.descripcion ?? tpl.categories?.nombre ?? 'esta recurrente' });
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    setIsArchiving(true);
    try {
      await RecurringService.archiveTemplate(archiveTarget.id);
      await load();
      setArchiveTarget(null);
      notifySuccess('Recurrente pausada');
    } catch {
      notifyError('No se pudo pausar la recurrente');
    } finally {
      setIsArchiving(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <View style={[s.header, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Recurrentes</Text>
        {isAdmin ? (
          <Pressable onPress={openCreateModal} style={s.backBtn} hitSlop={8}>
            <Text style={{ color: colors.primary, fontSize: 16 }}>+ Nueva</Text>
          </Pressable>
        ) : (
          <View style={s.backBtn} />
        )}
      </View>

      {isLoading ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={s.content}>
          {currentHousehold && (
            <View style={[s.switcher, { borderColor: colors.textTertiary }]}>
              <Pressable
                style={[s.switcherBtn, !isHouseholdContext && { backgroundColor: colors.primary }]}
                onPress={() => setHouseholdContext(false)}
              >
                <Text style={[s.switcherLabel, { color: !isHouseholdContext ? '#fff' : colors.textPrimary }]}>Personal</Text>
              </Pressable>
              <Pressable
                style={[s.switcherBtn, isHouseholdContext && { backgroundColor: colors.primary }]}
                onPress={() => setHouseholdContext(true)}
              >
                <Text style={[s.switcherLabel, { color: isHouseholdContext ? '#fff' : colors.textPrimary }]}>{currentHousehold.nombre}</Text>
              </Pressable>
            </View>
          )}

          <Text style={[Typography.label, { color: colors.textTertiary, letterSpacing: 0.3 }]}>PLANTILLAS ACTIVAS</Text>

          {templates.length === 0 ? (
            <View style={s.empty}>
              <Ionicons name="repeat-outline" size={44} color={colors.textTertiary} />
              <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Sin recurrentes activas</Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
                {isAdmin ? 'Creá una para que aparezca sola cada mes, lista para confirmar' : 'El admin del hogar todavía no configuró recurrentes'}
              </Text>
              {isAdmin && (
                <Pressable style={[s.newBtn, { backgroundColor: colors.primary }]} onPress={openCreateModal}>
                  <Text style={[Typography.label, { color: '#fff' }]}>+ Nueva recurrente</Text>
                </Pressable>
              )}
            </View>
          ) : (
            templates.map((tpl) => {
              const isIngreso = tpl.tipo === 'ingreso';
              const label = tpl.descripcion ?? tpl.categories?.nombre ?? 'Sin descripción';
              return (
                <View key={tpl.id} style={[s.card, { backgroundColor: colors.surface }]}>
                  <View style={[s.icon, { backgroundColor: isIngreso ? colors.incomeLight : colors.expenseLight }]}>
                    <Ionicons
                      name={tpl.categories?.icono ? resolveCategoryIcon(tpl.categories.icono) : (isIngreso ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline')}
                      size={18}
                      color={isIngreso ? colors.income : colors.expense}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={s.cardTopRow}>
                      <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>{label}</Text>
                      <Text style={[Typography.amountSmall, { color: isIngreso ? colors.income : colors.expense }]}>
                        {isIngreso ? '+' : '−'}{formatCurrency(tpl.monto, currency)}{tpl.monto_variable ? '*' : ''}
                      </Text>
                    </View>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>
                      {FREQ_LABEL[tpl.frecuencia]} · día {tpl.dia_del_mes}{tpl.monto_variable ? ' · monto variable' : ''}
                    </Text>
                    {isAdmin && (
                      <View style={s.cardActions}>
                        <Pressable onPress={() => openEditModal(tpl)} hitSlop={8}>
                          <Text style={[Typography.label, { color: colors.primary }]}>Editar</Text>
                        </Pressable>
                        <Pressable onPress={() => handleArchive(tpl)} hitSlop={8}>
                          <Text style={[Typography.label, { color: colors.error }]}>Pausar</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            })
          )}

          {history.length > 0 && (
            <>
              <Text style={[Typography.label, { color: colors.textTertiary, letterSpacing: 0.3, marginTop: Spacing[4] }]}>HISTORIAL</Text>
              {history.map((occ) => {
                const tpl = occ.template;
                const isIngreso = tpl.tipo === 'ingreso';
                const label = tpl.descripcion ?? tpl.categories?.nombre ?? 'Sin descripción';
                const isConfirmada = occ.estado === 'confirmada';
                return (
                  <View key={occ.id} style={[s.historyRow, { backgroundColor: colors.surface }]}>
                    <Ionicons
                      name={isConfirmada ? 'checkmark-circle-outline' : 'play-skip-forward-outline'}
                      size={16}
                      color={isConfirmada ? colors.income : colors.textTertiary}
                    />
                    <Text style={[Typography.bodySmall, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                      {label} · {formatPeriodo(occ.periodo)}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {isConfirmada ? formatCurrency(occ.monto_confirmado ?? tpl.monto, currency) : 'Omitida'}
                    </Text>
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      )}

      <RecurringTemplateModal
        visible={showModal}
        editingTemplate={editingTemplate}
        currency={currency}
        householdId={contextHouseholdId}
        userId={user?.id ?? null}
        onClose={() => setShowModal(false)}
        onSaved={load}
      />

      <ConfirmDialog
        visible={!!archiveTarget}
        title="Pausar recurrente"
        message={`¿Pausar "${archiveTarget?.label ?? ''}"? No se van a generar más pendientes, pero el historial queda intacto.`}
        confirmLabel="Pausar"
        destructive
        loading={isArchiving}
        onConfirm={confirmArchive}
        onCancel={() => setArchiveTarget(null)}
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
    backBtn: { padding: Spacing[1], minWidth: 60 },

    content: { padding: Spacing[4], gap: Spacing[3], paddingBottom: 40 },

    switcher: { flexDirection: 'row', borderWidth: 1.5, borderRadius: 8, overflow: 'hidden', alignSelf: 'flex-start', marginBottom: Spacing[2] },
    switcherBtn: { paddingHorizontal: 18, paddingVertical: 10 },
    switcherLabel: { fontSize: FontSize.md, fontFamily: FontFamily.semiBold },

    empty: { alignItems: 'center', paddingVertical: 40, gap: Spacing[3] },
    newBtn: { paddingHorizontal: Spacing[5], paddingVertical: Spacing[3], borderRadius: BorderRadius.full, marginTop: Spacing[2] },

    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
      ...Shadow.sm,
    },
    icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    cardActions: { flexDirection: 'row', gap: Spacing[4], marginTop: Spacing[2] },

    historyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[2],
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
  });
