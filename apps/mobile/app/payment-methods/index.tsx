import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  TextInput,
  Modal,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { CreditCardSwatch } from '@/src/components/ui/CreditCardFace';

import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import type { PaymentMethod, PaymentMethodType } from '@fiaka/shared';

import { PaymentMethodService } from '@/src/services/payment-method.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import { BANKS, CARD_BRANDS, bankById } from '@/src/constants/banks';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { AppSwitch } from '@/src/components/ui/AppSwitch';
import { Toast } from '@/src/components/ui/Toast';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TIPOS: { value: PaymentMethodType; label: string; icon: IconName }[] = [
  { value: 'efectivo', label: 'Efectivo', icon: 'cash-outline' },
  { value: 'debito', label: 'Débito', icon: 'card-outline' },
  { value: 'credito', label: 'Crédito', icon: 'card-outline' },
  { value: 'transferencia', label: 'Transferencia', icon: 'swap-horizontal-outline' },
  { value: 'billetera_virtual', label: 'Billetera virtual', icon: 'phone-portrait-outline' },
  { value: 'otro', label: 'Otro', icon: 'ellipsis-horizontal-outline' },
];

// Auto-formato de miles mientras se tipea (mismo criterio que el resto de la app).
function formatAmountInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function parseAmount(formatted: string): number | null {
  const digits = formatted.replace(/\./g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function parseDay(raw: string): number | null {
  const n = Number(raw.replace(/\D/g, ''));
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

export default function PaymentMethodsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { tipo: tipoParam } = useLocalSearchParams<{ tipo?: string }>();
  const { user } = useAuthStore();

  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [nombre, setNombre] = useState('');
  const [selectedTipo, setSelectedTipo] = useState<PaymentMethodType>('efectivo');
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PaymentMethod | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Campos exclusivos de tarjeta de crédito
  const [banco, setBanco] = useState<string | null>(null);
  const [marca, setMarca] = useState<string | null>(null);
  const [diaCierre, setDiaCierre] = useState('');
  const [diaVencimiento, setDiaVencimiento] = useState('');
  // Se prende al intentar guardar con datos faltantes: marca los campos en rojo.
  const [showErrors, setShowErrors] = useState(false);
  const [limite, setLimite] = useState('');
  const [saldoInicial, setSaldoInicial] = useState('');
  const [usaAlerta, setUsaAlerta] = useState(true);
  const [alertaPct, setAlertaPct] = useState('80');

  const esCredito = selectedTipo === 'credito';
  // Débito, transferencia y billeteras también son "de un banco": se elige para
  // mostrar el nombre y el color (en crédito es obligatorio, acá es opcional).
  const pideBanco = esCredito || selectedTipo === 'debito' || selectedTipo === 'transferencia' || selectedTipo === 'billetera_virtual';

  useEffect(() => {
    loadMethods();
  }, [user]);

  // Entrada directa desde Home ("Agregar tarjeta") — abre el modal ya en modo tarjeta.
  useEffect(() => {
    if (tipoParam === 'credito') openModal('credito');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoParam]);

  async function loadMethods() {
    if (!user) return;
    setIsLoading(true);
    try {
      const data = await PaymentMethodService.getForUser(user.id);
      setMethods(data);
    } catch {
      notifyError('No se pudieron cargar los métodos de pago');
    } finally {
      setIsLoading(false);
    }
  }

  function openModal(initialTipo: PaymentMethodType = 'efectivo') {
    setNombre('');
    setSelectedTipo(initialTipo);
    setBanco(null);
    setMarca(null);
    setDiaCierre('');
    setDiaVencimiento('');
    setShowErrors(false);
    setLimite('');
    setSaldoInicial('');
    setUsaAlerta(true);
    setAlertaPct('80');
    setShowModal(true);
  }

  async function handleCreate() {
    if (!nombre.trim() || !user) return;

    if (esCredito) {
      if (!banco || !parseDay(diaCierre) || !parseDay(diaVencimiento)) setShowErrors(true);
      if (!banco) { notifyError('Elegí el banco de la tarjeta'); return; }
      if (!parseDay(diaCierre)) { notifyError('El día de cierre debe estar entre 1 y 31'); return; }
      if (!parseDay(diaVencimiento)) { notifyError('El día de vencimiento debe estar entre 1 y 31'); return; }
    }

    setIsSaving(true);
    try {
      const base = {
        nombre: nombre.trim(),
        tipo: selectedTipo,
        ...(!esCredito && parseAmount(saldoInicial) ? { saldo_inicial: parseAmount(saldoInicial)! } : {}),
      };
      const extra = esCredito
        ? {
            banco,
            marca: marca ?? 'otra',
            dia_cierre: parseDay(diaCierre),
            dia_vencimiento: parseDay(diaVencimiento),
            limite: parseAmount(limite),
            alerta_porcentaje: usaAlerta ? (Number(alertaPct) || 80) : null,
            // El color sale del banco: no se le pide al usuario.
            color: bankById(banco)?.color ?? null,
          }
        : pideBanco && banco
          ? { banco, color: bankById(banco)?.color ?? null }
          : {};

      const created = await PaymentMethodService.create({ ...base, ...extra }, user.id);
      setMethods((prev) => [...prev, created]);
      setShowModal(false);
    } catch {
      notifyError('No se pudo crear el método de pago');
    } finally {
      setIsSaving(false);
    }
  }

  function handleDelete(method: PaymentMethod) {
    setDeleteTarget(method);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await PaymentMethodService.archive(deleteTarget.id);
      setMethods((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      notifyError('No se pudo archivar el método de pago');
    } finally {
      setIsDeleting(false);
    }
  }

  const getTipoInfo = (tipo: PaymentMethodType) => TIPOS.find((t) => t.value === tipo) ?? TIPOS[0];

  const s = styles(colors);

  return (
    <View style={s.container}>
      <View style={[s.header, { paddingTop: insets.top + 48 }]}>
        <Pressable
          onPress={() => router.back()}
          style={s.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <BackLabel />
        </Pressable>
        <View
          style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 48, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
          pointerEvents="none"
        >
          <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Métodos de pago</Text>
        </View>
        <Pressable style={s.addBtn} onPress={() => openModal()}>
          <Text style={{ fontSize: 20, color: colors.primary }}>+</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={s.content}>
          {methods.length === 0 ? (
            <View style={s.emptyState}>
              <Ionicons name="card-outline" size={48} color={colors.textTertiary} style={{ marginBottom: Spacing[3] }} />
              <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[2] }]}>
                Sin métodos de pago
              </Text>
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
                Agregá tus tarjetas, efectivo y billeteras para registrarlas en cada transacción
              </Text>
              <Pressable style={[s.emptyBtn, { backgroundColor: colors.primary }]} onPress={() => openModal()}>
                <Text style={[Typography.headingSmall, { color: '#fff' }]}>Agregar método</Text>
              </Pressable>
            </View>
          ) : (
            methods.map((method) => {
              const info = getTipoInfo(method.tipo);
              const bank = bankById(method.banco);
              const isCard = method.tipo === 'credito';
              const accent = method.color ?? bank?.color ?? colors.primaryLight;

              return (
                <Pressable
                  key={method.id}
                  style={[s.row, { backgroundColor: colors.surface }]}
                  onPress={() => {
                    if (isCard) router.push(`/cards/${method.id}` as Parameters<typeof router.push>[0]);
                  }}
                  disabled={!isCard}
                >
                  {isCard ? (
                    <CreditCardSwatch accent={accent} />
                  ) : (
                    <View style={[s.iconBox, { backgroundColor: bank ? bank.color + '1F' : colors.primaryLight }]}>
                      <Ionicons name={info?.icon ?? 'card-outline'} size={20} color={bank?.color ?? colors.primary} />
                    </View>
                  )}

                  <View style={s.rowInfo}>
                    <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>{method.nombre}</Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {isCard
                        ? [bank?.nombre, method.marca ? method.marca.toUpperCase() : null, method.dia_cierre ? `cierra ${method.dia_cierre}` : null]
                            .filter(Boolean)
                            .join(' · ')
                        // Sin repetir el nombre: antes salía "Débito / Débito".
                        : [info?.label, bank?.nombre]
                            .filter((x) => x && x.toLowerCase() !== method.nombre.trim().toLowerCase())
                            .join(' · ')}
                    </Text>
                  </View>

                  {isCard && <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}

                  <Pressable onPress={() => handleDelete(method)} style={s.deleteBtn} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={colors.textTertiary} />
                  </Pressable>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}

      <Modal
        visible={showModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardPaddingView style={[s.modal, { backgroundColor: colors.background }]}>
          <View style={[s.modalHeader, { paddingTop: insets.top + 24 }]}>
            <Pressable onPress={() => setShowModal(false)}>
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              {esCredito ? 'Nueva tarjeta' : 'Nuevo método'}
            </Text>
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

          <ScrollView contentContainerStyle={s.modalContent} keyboardShouldPersistTaps="handled">
            <View>
              <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>TIPO</Text>
              <View style={s.tipoGrid}>
                {TIPOS.map((t) => (
                  <Pressable
                    key={t.value}
                    style={[s.tipoCard, { borderColor: colors.border }, selectedTipo === t.value && { borderColor: colors.primary, backgroundColor: colors.primaryLight }]}
                    onPress={() => setSelectedTipo(t.value)}
                  >
                    <Ionicons name={t.icon} size={22} color={selectedTipo === t.value ? colors.primary : colors.textSecondary} />
                    <Text style={[Typography.caption, { color: selectedTipo === t.value ? colors.primary : colors.textSecondary, textAlign: 'center' }]}>
                      {t.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View>
              <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
                {esCredito ? 'NOMBRE DE LA TARJETA' : 'NOMBRE'}
              </Text>
              <TextInput
                style={s.input}
                placeholder={esCredito ? 'Ej: Visa sueldo, Visa gastos' : 'Ej: Efectivo, Mercado Pago'}
                placeholderTextColor={colors.textTertiary}
                value={nombre}
                onChangeText={setNombre}
                onBlur={() => {}}
              />
              {esCredito && (
                <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: Spacing[1] }]}>
                  Poné un alias que la distinga: si tenés dos del mismo banco van a compartir color.
                </Text>
              )}
            </View>

            {/* ── Banco: crédito (obligatorio), débito, transferencia y billetera ── */}
            {pideBanco && (
                <View>
                  <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
                    {esCredito ? 'BANCO' : 'BANCO O BILLETERA (OPCIONAL)'}
                  </Text>
                  {esCredito && showErrors && !banco && (
                    <Text style={[Typography.caption, { color: colors.error, marginTop: -Spacing[1], marginBottom: Spacing[2] }]}>Elegí el banco de la tarjeta</Text>
                  )}
                  <View style={s.chipWrap}>
                    {BANKS.map((b) => {
                      const sel = banco === b.id;
                      return (
                        <Pressable
                          key={b.id}
                          style={[s.bankChip, { borderColor: sel ? b.color : colors.border, backgroundColor: sel ? b.color + '1A' : colors.surface }]}
                          // Fuera de crédito es opcional: tocar el elegido lo deselecciona.
                          onPress={() => setBanco(sel && !esCredito ? null : b.id)}
                        >
                          <View style={[s.bankDot, { backgroundColor: b.color }]} />
                          <Text style={[Typography.caption, { color: sel ? b.color : colors.textSecondary }]}>{b.nombre}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
            )}

            {/* ── Cuánto hay hoy (cuentas, no tarjetas) ───────────────────────
                Sin esto la cuenta arrancaba en $0 y había que "Ajustar saldo"
                (que además deja un ajuste en el historial desde el día uno). */}
            {!esCredito && (
              <View>
                <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>¿CUÁNTO TENÉS HOY? (OPCIONAL)</Text>
                <TextInput
                  style={s.input}
                  placeholder="Ej: 150.000"
                  placeholderTextColor={colors.textTertiary}
                  value={saldoInicial}
                  onChangeText={(t) => setSaldoInicial(formatAmountInput(t))}
                  keyboardType="decimal-pad"
                  onBlur={() => {}}
                />
                <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: Spacing[1] }]}>
                  Es el saldo con el que arranca la cuenta en Fiaka. Si lo dejás vacío, arranca en $0.
                </Text>
              </View>
            )}

            {/* ── Campos exclusivos de tarjeta de crédito ─────────────────── */}
            {esCredito && (
              <>
                <View>
                  <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>MARCA</Text>
                  <View style={s.chipWrap}>
                    {CARD_BRANDS.map((m) => {
                      const sel = marca === m.id;
                      return (
                        <Pressable
                          key={m.id}
                          style={[s.brandChip, { borderColor: sel ? colors.primary : colors.border, backgroundColor: sel ? colors.primaryLight : colors.surface }]}
                          onPress={() => setMarca(m.id)}
                        >
                          <Text style={[Typography.caption, { color: sel ? colors.primary : colors.textSecondary }]}>{m.nombre}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={s.dayRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>DÍA DE CIERRE</Text>
                    <TextInput
                      style={[s.input, showErrors && !parseDay(diaCierre) && { borderColor: colors.error }]}
                      placeholder="Ej: 25"
                      placeholderTextColor={colors.textTertiary}
                      value={diaCierre}
                      onChangeText={(t) => setDiaCierre(t.replace(/\D/g, '').slice(0, 2))}
                      keyboardType="number-pad"
                      onBlur={() => {}}
                    />
                    {showErrors && !parseDay(diaCierre) && (
                      <Text style={[Typography.caption, { color: colors.error, marginTop: 4 }]}>Completá el día (1 a 31)</Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>VENCIMIENTO</Text>
                    <TextInput
                      style={[s.input, showErrors && !parseDay(diaVencimiento) && { borderColor: colors.error }]}
                      placeholder="Ej: 10"
                      placeholderTextColor={colors.textTertiary}
                      value={diaVencimiento}
                      onChangeText={(t) => setDiaVencimiento(t.replace(/\D/g, '').slice(0, 2))}
                      keyboardType="number-pad"
                      onBlur={() => {}}
                    />
                    {showErrors && !parseDay(diaVencimiento) && (
                      <Text style={[Typography.caption, { color: colors.error, marginTop: 4 }]}>Completá el día (1 a 31)</Text>
                    )}
                  </View>
                </View>
                <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: -Spacing[2] }]}>
                  El cierre define en qué resumen cae cada compra. Comprás después del cierre y va al mes siguiente.
                </Text>

                <View>
                  <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>LÍMITE (OPCIONAL)</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Ej: 2.000.000"
                    placeholderTextColor={colors.textTertiary}
                    value={limite}
                    onChangeText={(t) => setLimite(formatAmountInput(t))}
                    keyboardType="number-pad"
                    onBlur={() => {}}
                  />
                </View>

                {!!parseAmount(limite) && (
                  <View>
                    <View style={s.switchRow}>
                      <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>Avisarme al acercarme al límite</Text>
                      <AppSwitch
                        value={usaAlerta}
                        onValueChange={setUsaAlerta}
                      />
                    </View>
                    {usaAlerta && (
                      <View style={{ marginTop: Spacing[2] }}>
                        <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>AVISARME AL (%)</Text>
                        <View style={s.chipWrap}>
                          {['50', '70', '80', '90'].map((p) => (
                            <Pressable
                              key={p}
                              style={[s.brandChip, { borderColor: alertaPct === p ? colors.primary : colors.border, backgroundColor: alertaPct === p ? colors.primaryLight : colors.surface }]}
                              onPress={() => setAlertaPct(p)}
                            >
                              <Text style={[Typography.caption, { color: alertaPct === p ? colors.primary : colors.textSecondary }]}>{p}%</Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      <ConfirmDialog
        visible={!!deleteTarget}
        title="Archivar método de pago"
        message={`¿Archivar "${deleteTarget?.nombre}"? Deja de aparecer para cargar movimientos, pero los que ya tiene quedan en tu historial.`}
        confirmLabel="Archivar"
        destructive
        loading={isDeleting}
        onConfirm={confirmDelete}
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
    rowInfo: { flex: 1, gap: 2 },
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
    modalContent: { padding: Spacing[4], gap: Spacing[4], paddingBottom: Spacing[16] },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[5],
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
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    bankChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
      borderWidth: 1,
    },
    bankDot: { width: 10, height: 10, borderRadius: 5 },
    brandChip: {
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
      borderWidth: 1,
    },
    dayRow: { flexDirection: 'row', gap: Spacing[3] },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  });
