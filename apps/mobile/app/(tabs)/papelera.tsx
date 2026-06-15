import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  Alert,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

type TrashItem = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  deleted_at: string;
  categories: { nombre: string; icono: string; color: string } | null;
};

function getDaysLeft(deletedAt: string): number {
  const expires = new Date(deletedAt).getTime() + 30 * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expires - Date.now()) / (1000 * 60 * 60 * 24)));
}

export default function PapeleraScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();

  const [items, setItems] = useState<TrashItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadTrash = useCallback(async () => {
    if (!user) return;
    try {
      const data = await TransactionsService.getTrash(user.id);
      setItems(data as TrashItem[]);
    } catch {
      Alert.alert('Error', 'No se pudo cargar la papelera');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setIsLoading(true);
    loadTrash();
  }, [loadTrash]);

  async function handleRestore(id: string) {
    try {
      await TransactionsService.restore(id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setItems((prev) => prev.filter((t) => t.id !== id));
    } catch {
      Alert.alert('Error', 'No se pudo restaurar la transacción');
    }
  }

  function handlePermanentDelete(id: string, descripcion: string | null) {
    Alert.alert(
      'Eliminar definitivamente',
      `¿Eliminar "${descripcion ?? 'esta transacción'}" de forma permanente? Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await TransactionsService.permanentDelete(id);
              await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setItems((prev) => prev.filter((t) => t.id !== id));
            } catch {
              Alert.alert('Error', 'No se pudo eliminar la transacción');
            }
          },
        },
      ]
    );
  }

  function handleEmptyTrash() {
    if (items.length === 0) return;
    Alert.alert(
      'Vaciar papelera',
      `Se eliminarán permanentemente ${items.length} transacción${items.length !== 1 ? 'es' : ''}. Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Vaciar',
          style: 'destructive',
          onPress: async () => {
            try {
              await TransactionsService.emptyTrash(user!.id);
              await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setItems([]);
            } catch {
              Alert.alert('Error', 'No se pudo vaciar la papelera');
            }
          },
        },
      ]
    );
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="arrow-back" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 16 }}>Volver</Text>
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Papelera</Text>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
            Se eliminan definitivamente a los 30 días
          </Text>
        </View>
        {items.length > 0 && (
          <Pressable onPress={handleEmptyTrash}>
            <Text style={[Typography.label, { color: colors.error }]}>Vaciar</Text>
          </Pressable>
        )}
      </View>

      {isLoading ? (
        <Spinner color={colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          ListEmptyComponent={
            <View style={s.empty}>
              <Ionicons name="trash-outline" size={52} color={colors.textTertiary} />
              <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
                La papelera está vacía
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
                Las transacciones que elimines aparecerán acá por 30 días
              </Text>
            </View>
          }
          ItemSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
          renderItem={({ item }) => {
            const daysLeft = getDaysLeft(item.deleted_at);
            const isIngreso = item.tipo === 'ingreso';
            const isUrgent = daysLeft <= 3;

            return (
              <View style={[s.row, { backgroundColor: colors.surface }]}>
                {/* Ícono con categoría */}
                <View style={[s.icon, { backgroundColor: isIngreso ? colors.incomeLight : colors.expenseLight }]}>
                  {item.categories?.icono ? (
                    <Text style={{ fontSize: 20 }}>{item.categories.icono}</Text>
                  ) : (
                    <Ionicons
                      name={isIngreso ? 'cash-outline' : 'card-outline'}
                      size={20}
                      color={isIngreso ? colors.income : colors.expense}
                    />
                  )}
                </View>

                {/* Info */}
                <View style={s.info}>
                  <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                    {item.descripcion ?? item.categories?.nombre ?? 'Sin descripción'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
                    {item.categories && (
                      <View style={[s.catBadge, { backgroundColor: item.categories.color + '20' }]}>
                        <Text style={[Typography.caption, { color: item.categories.color }]}>
                          {item.categories.nombre}
                        </Text>
                      </View>
                    )}
                    <Text style={[Typography.caption, {
                      color: isUrgent ? colors.error : colors.textTertiary,
                      fontWeight: isUrgent ? '600' : 'normal',
                    }]}>
                      {daysLeft === 0 ? 'Expira hoy' : `${daysLeft}d restantes`}
                    </Text>
                  </View>
                </View>

                {/* Monto + acciones */}
                <View style={s.right}>
                  <Text style={[Typography.amountSmall, { color: isIngreso ? colors.income : colors.expense }]}>
                    {isIngreso ? '+' : '-'}{formatCurrency(item.monto, item.moneda as Parameters<typeof formatCurrency>[1])}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: Spacing[1] }}>
                    <Pressable
                      style={[s.actionBtn, { backgroundColor: colors.primaryLight }]}
                      onPress={() => handleRestore(item.id)}
                    >
                      <Text style={[Typography.caption, { color: colors.primary }]}>Restaurar</Text>
                    </Pressable>
                    <Pressable
                      style={[s.actionBtn, { backgroundColor: colors.errorLight }]}
                      onPress={() => handlePermanentDelete(item.id, item.descripcion)}
                    >
                      <Text style={[Typography.caption, { color: colors.error }]}>Borrar</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      padding: Spacing[4],
      gap: Spacing[3],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backBtn: { paddingTop: 4 },

    list: { padding: Spacing[4], paddingBottom: 40, flexGrow: 1 },

    empty: {
      alignItems: 'center',
      paddingTop: 80,
      gap: Spacing[3],
    },

    row: {
      flexDirection: 'row',
      alignItems: 'center',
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
    },
    info: { flex: 1, gap: 4 },
    catBadge: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
      borderRadius: BorderRadius.sm,
    },
    right: { alignItems: 'flex-end', gap: Spacing[1] },
    actionBtn: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 4,
      borderRadius: BorderRadius.full,
    },
  });

