import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Alert,
  Switch,
  Platform,
  Modal,
  FlatList,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Spinner } from '@/src/components/ui/Spinner';

import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { CreateTransactionSchema } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { CategoryService } from '@/src/services/category.service';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Spacing } from '@/src/theme';
import type { Category, PaymentMethod } from '@fiaka/shared';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const ITEM_HEIGHT = 44;

const CURRENCY_SYMBOL: Record<string, string> = {
  ARS: '$', USD: 'US$', BRL: 'R$', CLP: '$', COP: '$', UYU: '$U', PEN: 'S/', GBP: '£',
};

export default function NewTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tipo?: string }>();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const today = new Date();
  const [tipo, setTipo] = useState<'ingreso' | 'egreso'>(params.tipo === 'ingreso' ? 'ingreso' : 'egreso');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [day, setDay] = useState(today.getDate());
  const [month, setMonth] = useState(today.getMonth());
  const [year, setYear] = useState(today.getFullYear());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [esCompartida, setEsCompartida] = useState(false);
  const [esRecurrente, setEsRecurrente] = useState(false);
  const [frecuencia, setFrecuencia] = useState<'mensual' | 'anual'>('mensual');
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  const [subcategories, setSubcategories] = useState<Category[]>([]);
  const [subcatId, setSubcatId] = useState<string | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const amountRef = useRef<TextInput>(null);
  const subRowOpacity = useSharedValue(0);

  const isIngreso = tipo === 'ingreso';
  const accentColor = isIngreso ? colors.income : colors.expense;
  const currencySymbol = CURRENCY_SYMBOL[user?.moneda_preferida ?? 'ARS'] ?? '$';
  const formattedDate = `${String(day).padStart(2, '0')} ${MONTHS[month]} ${year}`;
  const householdName = currentHousehold?.nombre ?? 'Hogar';

  useEffect(() => {
    loadCategories();
    if (user) PaymentMethodService.getForUser(user.id).then(setPaymentMethods).catch(() => {});
    setTimeout(() => amountRef.current?.focus(), 200);
  }, []);

  useEffect(() => {
    loadCategories();
    setCategoriaId(null);
    setSelectedParentId(null);
    setSubcategories([]);
    setSubcatId(null);
    subRowOpacity.value = 0;
  }, [tipo]);

  async function loadCategories() {
    if (!user) return;
    try {
      const data = await CategoryService.getForUser(user.id, tipo);
      setCategories(data);
    } catch { /* silent */ }
  }

  const subRowStyle = useAnimatedStyle(() => ({
    opacity: subRowOpacity.value,
    transform: [{ translateY: (1 - subRowOpacity.value) * 6 }],
  }));

  async function handleCategorySelect(cat: Category) {
    if (selectedParentId === cat.id) {
      setSelectedParentId(null);
      setCategoriaId(null);
      setSubcatId(null);
      setSubcategories([]);
      subRowOpacity.value = withTiming(0, { duration: 160 });
      return;
    }
    setSelectedParentId(cat.id);
    setCategoriaId(cat.id);
    setSubcatId(null);
    setSubcategories([]);
    subRowOpacity.value = withTiming(0, { duration: 100 });
    try {
      const subs = await CategoryService.getSubcategories(cat.id);
      setSubcategories(subs);
      if (subs.length > 0) subRowOpacity.value = withTiming(1, { duration: 200 });
    } catch { /* silent */ }
  }

  function handleSubcatSelect(sub: Category) {
    if (subcatId === sub.id) {
      setSubcatId(null);
      setCategoriaId(selectedParentId);
    } else {
      setSubcatId(sub.id);
      setCategoriaId(sub.id);
    }
  }

  async function handleSave() {
    if (!categoriaId) {
      Alert.alert('Falta categoría', 'Elegí una categoría para continuar');
      return;
    }
    const montoNum = parseFloat(monto.replace(',', '.'));
    if (isNaN(montoNum) || montoNum <= 0) {
      Alert.alert('Monto inválido', 'Ingresá un monto mayor a cero');
      return;
    }

    const fechaStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const input = {
      tipo,
      monto: montoNum,
      moneda: user?.moneda_preferida ?? ('ARS' as const),
      categoria_id: categoriaId,
      payment_method_id: paymentMethodId,
      fecha: fechaStr,
      descripcion: descripcion || null,
      es_recurrente: esRecurrente,
      recurrencia_config: esRecurrente ? { frecuencia, dia_del_mes: day } : null,
      es_compartida: esCompartida,
      household_id: esCompartida ? (currentHousehold?.id ?? null) : null,
    };

    const result = CreateTransactionSchema.safeParse(input);
    if (!result.success) {
      Alert.alert('Error', result.error.errors[0]?.message ?? 'Datos inválidos');
      return;
    }
    if (!user) return;

    setIsLoading(true);
    try {
      await TransactionsService.create(result.data, user.id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch {
      Alert.alert('Error', 'No se pudo guardar la transacción');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      {/* ── Handle ───────────────────────────────────────────────────── */}
      <View style={s.handleWrap}>
        <View style={[s.handle, { backgroundColor: colors.border }]} />
      </View>

      {/* ── Header ───────────────────────────────────────────────────── */}
      <View style={s.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.5 }]}
          hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
        >
          <Ionicons name="close" size={20} color={colors.textSecondary} />
        </Pressable>

        <View style={s.typeRow}>
          {(['egreso', 'ingreso'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTipo(t); }}
              style={[s.typeTab, tipo === t && { borderBottomColor: accentColor, borderBottomWidth: 2 }]}
            >
              <Text style={[s.typeLabel, { color: tipo === t ? accentColor : colors.textTertiary }]}>
                {t === 'ingreso' ? 'Ingreso' : 'Egreso'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={{ width: 36 }} />
      </View>

      {/* hairline */}
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Monto ────────────────────────────────────────────────────── */}
        <View style={s.amountSection}>
          <Text style={[s.currencySymbol, { color: colors.textTertiary }]}>{currencySymbol}</Text>
          <TextInput
            ref={amountRef}
            style={[s.amountInput, { color: accentColor }]}
            placeholder="0"
            placeholderTextColor={colors.border}
            value={monto}
            onChangeText={setMonto}
            keyboardType="decimal-pad"
            onBlur={() => {}}
          />
        </View>

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Categorías ───────────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>CATEGORÍA</Text>
          <View style={s.categoryGrid}>
            {categories.map((cat) => {
              const active = selectedParentId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  style={[
                    s.categoryChip,
                    { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface },
                  ]}
                  onPress={() => handleCategorySelect(cat)}
                >
                  <Text style={{ fontSize: 14 }}>{cat.icono}</Text>
                  <Text style={[s.categoryLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                    {cat.nombre}
                  </Text>
                </Pressable>
              );
            })}

            {/* (+) Nueva categoría */}
            <Pressable
              style={[s.categoryChip, s.categoryChipNew, { borderColor: colors.border }]}
              onPress={() => router.push('/categories' as Parameters<typeof router.push>[0])}
            >
              <Ionicons name="add" size={14} color={colors.textTertiary} />
              <Text style={[s.categoryLabel, { color: colors.textTertiary }]}>Nueva</Text>
            </Pressable>
          </View>

          {subcategories.length > 0 && (
            <Animated.View style={[{ marginTop: 12 }, subRowStyle]}>
              <Text style={[s.fieldLabel, { color: colors.textTertiary, marginBottom: 8 }]}>SUBCATEGORÍA</Text>
              <View style={s.categoryGrid}>
                {subcategories.map((sub) => {
                  const active = subcatId === sub.id;
                  return (
                    <Pressable
                      key={sub.id}
                      style={[
                        s.categoryChip,
                        { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface },
                      ]}
                      onPress={() => handleSubcatSelect(sub)}
                    >
                      <Text style={{ fontSize: 12 }}>{sub.icono}</Text>
                      <Text style={[s.categoryLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                        {sub.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          )}
        </View>

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Descripción ──────────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>DESCRIPCIÓN</Text>
          <TextInput
            style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.surface }]}
            placeholder="Opcional"
            placeholderTextColor={colors.textTertiary}
            value={descripcion}
            onChangeText={setDescripcion}
            onBlur={() => {}}
          />
        </View>

        {/* ── Fecha ────────────────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>FECHA</Text>
          <Pressable
            style={[s.fieldRow, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={[s.fieldRowText, { color: colors.textPrimary }]}>{formattedDate}</Text>
            <Ionicons name="calendar-outline" size={16} color={colors.textTertiary} />
          </Pressable>
        </View>

        {/* ── Método de pago ───────────────────────────────────────────── */}
        {paymentMethods.length > 0 && (
          <View style={s.section}>
            <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>MÉTODO DE PAGO</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {[{ id: null, nombre: 'Sin especificar' } as { id: string | null; nombre: string }, ...paymentMethods].map((m) => {
                const active = paymentMethodId === m.id;
                return (
                  <Pressable
                    key={m.id ?? 'none'}
                    style={[
                      s.chipSmall,
                      { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface },
                    ]}
                    onPress={() => setPaymentMethodId(m.id)}
                  >
                    <Text style={[s.chipSmallLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                      {m.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Personal / Hogar ─────────────────────────────────────────── */}
        {currentHousehold && (
          <>
            <View style={s.section}>
              <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>TIPO</Text>
              <View style={[s.pillToggle, { borderColor: colors.border }]}>
                <Pressable
                  style={[s.pillOption, !esCompartida && { backgroundColor: colors.surfaceElevated }]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setEsCompartida(false); }}
                >
                  <Text style={[s.pillOptionLabel, { color: !esCompartida ? colors.textPrimary : colors.textSecondary }]}>
                    Personal
                  </Text>
                </Pressable>
                <Pressable
                  style={[s.pillOption, esCompartida && { backgroundColor: colors.surfaceElevated }]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setEsCompartida(true); }}
                >
                  <Text style={[s.pillOptionLabel, { color: esCompartida ? colors.textPrimary : colors.textSecondary }]}>
                    {householdName}
                  </Text>
                </Pressable>
              </View>
              {esCompartida && (
                <Text style={[s.fieldNote, { color: colors.textSecondary }]}>
                  Se registrará en el hogar {householdName}
                </Text>
              )}
            </View>
            <View style={[s.hairline, { backgroundColor: colors.border }]} />
          </>
        )}

        {/* ── Recurrente ───────────────────────────────────────────────── */}
        <View style={s.section}>
          <View style={s.switchRow}>
            <Text style={[s.switchLabel, { color: colors.textPrimary }]}>Recurrente</Text>
            <Switch
              value={esRecurrente}
              onValueChange={setEsRecurrente}
              trackColor={{ false: colors.border, true: accentColor }}
              ios_backgroundColor={colors.border}
            />
          </View>
          {esRecurrente && (
            <View style={[s.frecuenciaRow, { marginTop: 12 }]}>
              {(['mensual', 'anual'] as const).map((f) => (
                <Pressable
                  key={f}
                  style={[
                    s.frecuenciaBtn,
                    { borderColor: frecuencia === f ? accentColor : colors.border, backgroundColor: frecuencia === f ? accentColor : colors.surface },
                  ]}
                  onPress={() => setFrecuencia(f)}
                >
                  <Text style={[s.frecuenciaLabel, { color: frecuencia === f ? '#FAF7F2' : colors.textSecondary }]}>
                    {f === 'mensual' ? 'Mensual' : 'Anual'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Guardar ──────────────────────────────────────────────────── */}
        <Pressable
          style={({ pressed }) => [s.saveBtn, { backgroundColor: accentColor }, pressed && { opacity: 0.85 }]}
          onPress={handleSave}
          disabled={isLoading}
        >
          {isLoading
            ? <Spinner color="#FAF7F2" />
            : <Text style={s.saveBtnLabel}>
                {isIngreso ? 'Guardar ingreso' : 'Guardar egreso'}
              </Text>
          }
        </Pressable>

        <View style={{ height: 32 }} />
      </ScrollView>

      <DatePickerModal
        visible={showDatePicker}
        day={day}
        month={month}
        year={year}
        onConfirm={(d, m, y) => { setDay(d); setMonth(m); setYear(y); setShowDatePicker(false); }}
        onCancel={() => setShowDatePicker(false)}
        colors={colors}
      />
    </View>
  );
}

// ─── Date Picker ─────────────────────────────────────────────────────────────

function DatePickerModal({
  visible, day, month, year, onConfirm, onCancel, colors,
}: {
  visible: boolean;
  day: number; month: number; year: number;
  onConfirm: (d: number, m: number, y: number) => void;
  onCancel: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const [selDay, setSelDay] = useState(day);
  const [selMonth, setSelMonth] = useState(month);
  const [selYear, setSelYear] = useState(year);

  const currentYear = new Date().getFullYear();
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 4 + i);

  useEffect(() => {
    if (visible) { setSelDay(day); setSelMonth(month); setSelYear(year); }
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: Spacing[4] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing[4] }}>
            <Pressable onPress={onCancel}>
              <Text style={{ fontSize: 15, color: colors.textSecondary, fontFamily: FontFamily.medium }}>Cancelar</Text>
            </Pressable>
            <Text style={{ fontSize: 15, color: colors.textPrimary, fontFamily: FontFamily.semiBold }}>Fecha</Text>
            <Pressable onPress={() => onConfirm(selDay, selMonth, selYear)}>
              <Text style={{ fontSize: 15, color: colors.primary, fontFamily: FontFamily.semiBold }}>Listo</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', height: ITEM_HEIGHT * 5 }}>
            <PickerColumn data={days} selected={selDay} onSelect={setSelDay} renderItem={(d) => String(d).padStart(2, '0')} colors={colors} />
            <PickerColumn data={MONTHS.map((_, i) => i)} selected={selMonth} onSelect={setSelMonth} renderItem={(i) => MONTHS[i] ?? ''} colors={colors} />
            <PickerColumn data={years} selected={selYear} onSelect={setSelYear} renderItem={(y) => String(y)} colors={colors} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function PickerColumn<T extends number>({
  data, selected, onSelect, renderItem, colors,
}: {
  data: T[];
  selected: T;
  onSelect: (v: T) => void;
  renderItem: (v: T) => string;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const ref = useRef<FlatList>(null);
  const selectedIndex = data.indexOf(selected);

  useEffect(() => {
    if (ref.current && selectedIndex >= 0) {
      ref.current.scrollToIndex({ index: selectedIndex, animated: false, viewPosition: 0.5 });
    }
  }, []);

  return (
    <FlatList
      ref={ref}
      data={data}
      keyExtractor={(item) => String(item)}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_HEIGHT}
      decelerationRate="fast"
      getItemLayout={(_, index) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index })}
      renderItem={({ item }) => (
        <Pressable
          style={{ height: ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => onSelect(item)}
        >
          <Text style={{
            fontSize: 15,
            fontFamily: item === selected ? FontFamily.monoBold : FontFamily.mono,
            color: item === selected ? colors.textPrimary : colors.textTertiary,
          }}>
            {renderItem(item)}
          </Text>
        </Pressable>
      )}
    />
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Handle
    handleWrap: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
    handle: { width: 40, height: 4, borderRadius: 2 },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 0,
    },
    closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },

    typeRow: { flexDirection: 'row' },
    typeTab: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    typeLabel: { fontSize: 15, fontFamily: FontFamily.semiBold },

    hairline: { height: 0.5 },

    // Scroll content
    content: { paddingBottom: 24, gap: 0 },

    // Each section has its own padding
    section: { paddingHorizontal: 20, paddingVertical: 16, gap: 10 },

    // Amount hero
    amountSection: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      paddingHorizontal: 20,
      paddingVertical: 20,
    },
    currencySymbol: { fontSize: 26, fontFamily: FontFamily.mono, paddingBottom: 6 },
    amountInput: {
      flex: 1,
      fontSize: 52,
      fontFamily: FontFamily.monoBold,
      letterSpacing: -2,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },

    // Field label overline
    fieldLabel: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },

    // Categories
    categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    categoryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    categoryChipNew: {
      borderStyle: 'dashed',
    },
    categoryLabel: { fontSize: 13, fontFamily: FontFamily.medium },

    // Text input
    input: {
      borderWidth: 0.5,
      borderRadius: 4,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      fontFamily: FontFamily.regular,
    },

    // Date / generic field row
    fieldRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderWidth: 0.5,
      borderRadius: 4,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    fieldRowText: { fontSize: 15, fontFamily: FontFamily.regular },
    fieldNote: { fontSize: 12, fontFamily: FontFamily.regular, marginTop: 4 },

    // Payment method chips
    chipSmall: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    chipSmallLabel: { fontSize: 12, fontFamily: FontFamily.medium },

    // Personal / Hogar pill toggle
    pillToggle: {
      flexDirection: 'row',
      borderWidth: 0.5,
      borderRadius: 4,
      overflow: 'hidden',
      alignSelf: 'flex-start',
    },
    pillOption: { paddingHorizontal: 16, paddingVertical: 8 },
    pillOptionLabel: { fontSize: 13, fontFamily: FontFamily.medium },

    // Recurrente
    switchRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    switchLabel: { fontSize: 15, fontFamily: FontFamily.regular },

    frecuenciaRow: { flexDirection: 'row', gap: 8 },
    frecuenciaBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 10,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    frecuenciaLabel: { fontSize: 13, fontFamily: FontFamily.medium },

    // Save
    saveBtn: {
      marginHorizontal: 20,
      marginTop: 20,
      paddingVertical: 16,
      borderRadius: 4,
      alignItems: 'center',
    },
    saveBtnLabel: { fontSize: 16, fontFamily: FontFamily.semiBold, color: '#FAF7F2' },
  });
