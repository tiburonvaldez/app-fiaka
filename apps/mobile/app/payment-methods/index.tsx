import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useRouter } from 'expo-router';

import type { PaymentMethod, PaymentMethodType } from '@fiaka/shared';

import { PaymentMethodService } from '@/src/services/payment-method.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

const TIPOS: { value: PaymentMethodType; label: string; emoji: string }[] = [
  { value: 'efectivo', label: 'Efectivo', emoji: '💵' },
  { value: 'debito', label: 'Débito', emoji: '💳' },
  { value: 'credito', label: 'Crédito', emoji: '💳' },
  { value: 'transferencia', label: 'Transferencia', emoji: '🏦' },
  { value: 'billetera_virtual', label: 'Billetera virtual', emoji: '📱' },
  { value: 'otro', label: 'Otro', emoji: '💰' },
];

export default function PaymentMethodsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();

  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [nombre, setNombre] = useState('');
  const [selectedTipo, setSelectedTipo] = useState<PaymentMethodType>('efectivo');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadMethods();
  }, [user]);

  async function loadMethods() {
    if (!user) return;
    setIsLoading(true);
    try {
      const data = await PaymentMethodService.getForUser(user.id);
      setMethods(data);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los métodos de pago');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreate() {
    if (!nombre.trim() || !user) return;
    setIsSaving(true);
    try {
      const created = await PaymentMethodService.create(
        { nombre: nombre.trim(), tipo: selectedTipo },
        user.id
      );
      setMethods((prev) => [...prev, created]);
      setShowModal(false);
      setNombre('');
      setSelectedTipo('efectivo');
    } catch {
      Alert.alert('Error', 'No se pudo crear el método de pago');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(method: PaymentMethod) {
    Alert.alert('Eliminar', `¿Eliminar "${method.nombre}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await PaymentMethodService.delete(method.id);
            setMethods((prev) => prev.filter((m) => m.id !== method.id));
          } catch {
            Alert.alert('Error', 'No se pudo eliminar el método de pago');
          }
        },
      },
    ]);
  }

  const getTipoInfo = (tipo: PaymentMethodType) => TIPOS.find((t) => t.value === tipo) ?? TIPOS[0];

  const s = styles(colors);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Pressable
          onPress={() => router.back()}
          style={s.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Text style={{ fontSize: 16, color: colors.primary }}>← Volver</Text>
        </Pressable>
        <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Métodos de pago</Text>
        <Pressable style={s.addBtn} onPress={() => setShowModal(true)}>
          <Text style={{ fontSize: 20, color: colors.primary }}>+</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <Spinner color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={s.content}>
          {methods.length === 0 ? (
            <View style={s.emptyState}>
              <Text style={{ fontSize: 48, marginBottom: Spacing[3] }}>💳</Text>
              <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[2] }]}>
                Sin métodos de pago
              </Text>
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
                Agregá tus tarjetas, efectivo y billeteras para registrarlas en cada transacción
              </Text>
              <Pressable style={[s.emptyBtn, { backgroundColor: colors.primary }]} onPress={() => setShowModal(true)}>
                <Text style={[Typography.headingSmall, { color: '#fff' }]}>Agregar método</Text>
              </Pressable>
            </View>
          ) : (
            methods.map((method) => {
              const info = getTipoInfo(method.tipo);
              return (
                <View key={method.id} style={[s.row, { backgroundColor: colors.surface }]}>
                  <View style={[s.iconBox, { backgroundColor: colors.primaryLight }]}>
                    <Text style={{ fontSize: 22 }}>{info?.emoji}</Text>
                  </View>
                  <View style={s.rowInfo}>
                    <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>{method.nombre}</Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>{info?.label}</Text>
                  </View>
                  <Pressable onPress={() => handleDelete(method)} style={s.deleteBtn}>
                    <Text style={{ fontSize: 16, color: colors.textTertiary }}>🗑️</Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <View style={[s.modal, { backgroundColor: colors.background }]}>
          <View style={s.modalHeader}>
            <Pressable onPress={() => setShowModal(false)}>
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Nuevo método</Text>
            <Pressable onPress={handleCreate} disabled={!nombre.trim() || isSaving}>
              {isSaving ? (
                <Spinner color={colors.primary} />
              ) : (
                <Text style={[Typography.bodyMedium, { color: nombre.trim() ? colors.primary : colors.textTertiary }]}>
                  Guardar
                </Text>
              )}
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={s.modalContent}>
            <TextInput
              style={s.input}
              placeholder="Nombre (ej: Visa débito, Mercado Pago)"
              placeholderTextColor={colors.textTertiary}
              value={nombre}
              onChangeText={setNombre}
              autoFocus
            onBlur={() => {}}
            />

            <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>TIPO</Text>
            <View style={s.tipoGrid}>
              {TIPOS.map((t) => (
                <Pressable
                  key={t.value}
                  style={[s.tipoCard, { borderColor: colors.border }, selectedTipo === t.value && { borderColor: colors.primary, backgroundColor: colors.primaryLight }]}
                  onPress={() => setSelectedTipo(t.value)}
                >
                  <Text style={{ fontSize: 24 }}>{t.emoji}</Text>
                  <Text style={[Typography.caption, { color: selectedTipo === t.value ? colors.primary : colors.textSecondary, textAlign: 'center' }]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      </Modal>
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
      padding: Spacing[4],
      paddingTop: Spacing[6],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backBtn: { padding: Spacing[1] },
    addBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    content: { padding: Spacing[4], gap: Spacing[2] },
    emptyState: { alignItems: 'center', paddingTop: 60, padding: Spacing[6] },
    emptyBtn: { marginTop: Spacing[5], paddingHorizontal: Spacing[6], paddingVertical: Spacing[3], borderRadius: BorderRadius.lg },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
      gap: Spacing[3],
    },
    iconBox: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    rowInfo: { flex: 1 },
    deleteBtn: { padding: Spacing[2] },
    modal: { flex: 1 },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: Spacing[4],
      paddingTop: Spacing[6],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    modalContent: { padding: Spacing[4], gap: Spacing[4] },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
    },
    tipoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    tipoCard: {
      width: '30%',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      borderWidth: 1.5,
      gap: Spacing[1],
    },
  });

