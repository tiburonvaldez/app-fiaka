import { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';
import type { Currency } from '@fiaka/shared';

import { RecurringService, type OccurrenceRow } from '@/src/services/recurring.service';
import { useHaptics } from '@/src/hooks/useHaptics';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { notifyError, notifySuccessAction } from '@/src/utils/notify';

function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intDigits = rawInt.replace(/\D/g, '');
  const intFormatted = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

function parseAmount(formatted: string): number | null {
  const digits = formatted.replace(/\./g, '').replace(',', '.');
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Monto con el que se precarga la pendiente (ver `suggested_monto`).
function amountFor(occ: OccurrenceRow): number {
  return occ.suggested_monto ?? occ.template.monto;
}

type Props = {
  userId: string | null;
  householdId: string | null;
  isHouseholdContext: boolean;
  currency: Currency;
};

export function PendingRecurrentsSection({ userId, householdId, isHouseholdContext, currency }: Props) {
  const { colors } = useTheme();
  const router = useRouter();
  const haptics = useHaptics();

  const [occurrences, setOccurrences] = useState<OccurrenceRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const contextUserId = isHouseholdContext ? null : userId;
  const contextHouseholdId = isHouseholdContext ? householdId : null;

  const load = useCallback(async () => {
    if (!contextUserId && !contextHouseholdId) return;
    try {
      await RecurringService.ensureOccurrencesForCurrentPeriod(contextUserId, contextHouseholdId);
      const pending = await RecurringService.getPendingOccurrences(contextUserId, contextHouseholdId);
      setOccurrences(pending);
    } catch {
      // Esta sección es un plus sobre Home — si falla, no bloquea el resto.
    }
  }, [contextUserId, contextHouseholdId]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function handleConfirm(occ: OccurrenceRow) {
    const isEditing = editingId === occ.id;
    const monto = isEditing ? parseAmount(editAmount) : amountFor(occ);
    if (!monto) {
      notifyError('Ingresá un monto válido');
      return;
    }

    setConfirmingId(occ.id);
    try {
      await RecurringService.confirmOccurrence(occ.id, monto);
      haptics.success();
      setEditingId(null);
      setOccurrences((prev) => prev.filter((o) => o.id !== occ.id));

      const label = occ.template.descripcion ?? occ.template.categories?.nombre ?? 'Recurrente';
      notifySuccessAction(`${label} confirmado — ${formatCurrency(monto, currency)}`, 'Deshacer', async () => {
        try {
          await RecurringService.undoOccurrence(occ.id);
          load();
        } catch {
          notifyError('No se pudo deshacer');
        }
      });
    } catch {
      notifyError('No se pudo confirmar');
    } finally {
      setConfirmingId(null);
    }
  }

  function openEdit(occ: OccurrenceRow) {
    setEditingId(occ.id);
    setEditAmount(formatAmountInput(String(amountFor(occ)).replace('.', ',')));
  }

  if (occurrences.length === 0) return null;

  const s = styles(colors);

  return (
    <Animated.View
      entering={FadeIn.duration(280)}
      exiting={FadeOut.duration(200)}
      layout={LinearTransition}
      style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <Pressable
        style={[s.header, { backgroundColor: colors.primary }]}
        onPress={() => { haptics.light(); setCollapsed((c) => !c); }}
      >
        <View style={s.headerLeft}>
          <Text style={s.headerTitle}>PENDIENTES DE CONFIRMAR</Text>
          <View style={s.countBadge}>
            <Text style={s.countText}>{occurrences.length}</Text>
          </View>
        </View>
        <Ionicons name={collapsed ? 'chevron-down' : 'chevron-up'} size={16} color="#fff" />
      </Pressable>

      {collapsed ? null : (
      <>
      <View style={[s.list, { backgroundColor: colors.surface }]}>
        {occurrences.map((occ, i) => {
          const tpl = occ.template;
          const isEditing = editingId === occ.id;
          const isConfirming = confirmingId === occ.id;
          const label = tpl.descripcion ?? tpl.categories?.nombre ?? 'Recurrente';
          const accent = tpl.categories?.color ?? colors.primary;

          return (
            <Animated.View
              key={occ.id}
              layout={LinearTransition}
              exiting={FadeOut.duration(180)}
              style={[s.row, i < occurrences.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}
            >
              <View style={[s.icon, { backgroundColor: accent + '25' }]}>
                <Ionicons name={resolveCategoryIcon(tpl.categories?.icono ?? 'repeat-outline')} size={15} color={iconContrastColor(accent)} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>{label}</Text>
                {isEditing ? (
                  <View style={[s.editRow, { borderColor: colors.border, backgroundColor: colors.background }]}>
                    <Text style={{ color: colors.textSecondary }}>$</Text>
                    <TextInput
                      style={[s.editInput, { color: colors.textPrimary }]}
                      value={editAmount}
                      onChangeText={(t) => setEditAmount(formatAmountInput(t))}
                      keyboardType="decimal-pad"
                      autoFocus
                      onBlur={() => {}}
                    />
                  </View>
                ) : (
                  <Text style={[Typography.caption, { color: colors.textTertiary }]} numberOfLines={1}>
                    {tpl.monto_variable ? '~' : ''}{formatCurrency(amountFor(occ), currency)} · día {tpl.dia_del_mes}
                  </Text>
                )}
              </View>

              {tpl.monto_variable && !isEditing && (
                <Pressable onPress={() => openEdit(occ)} hitSlop={8} style={s.editIconBtn}>
                  <Ionicons name="pencil-outline" size={15} color={colors.textSecondary} />
                </Pressable>
              )}

              <Pressable
                onPress={() => handleConfirm(occ)}
                disabled={isConfirming}
                style={[s.confirmBtn, { backgroundColor: colors.primary }, isConfirming && { opacity: 0.6 }]}
              >
                <Text style={s.confirmLabel}>Confirmar</Text>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>

      <Pressable
        style={[s.footer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}
        onPress={() => router.push('/recurring')}
      >
        <Text style={[Typography.label, { color: colors.primary }]}>Ver todas en Recurrentes</Text>
      </Pressable>
      </>
      )}
    </Animated.View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    card: {
      borderWidth: 0.5,
      borderRadius: BorderRadius.xl,
      overflow: 'hidden',
      ...Shadow.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    headerTitle: { fontSize: 12, fontWeight: '600', color: '#fff', letterSpacing: 0.3 },
    countBadge: {
      backgroundColor: 'rgba(255,255,255,0.22)',
      borderRadius: BorderRadius.full,
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
    },
    countText: { fontSize: 11, color: '#fff', fontWeight: '600' },
    list: { paddingVertical: 2 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[3],
    },
    icon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    editIconBtn: { padding: 4 },
    editRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[2],
      paddingVertical: 4,
      marginTop: 4,
      alignSelf: 'flex-start',
    },
    editInput: { fontSize: 14, minWidth: 70, padding: 0 },
    confirmBtn: {
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.md,
    },
    confirmLabel: { fontSize: 12, fontWeight: '600', color: '#fff' },
    footer: {
      alignItems: 'center',
      paddingVertical: Spacing[2],
      borderTopWidth: 1,
    },
  });
