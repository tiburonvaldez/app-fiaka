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
  KeyboardAvoidingView,
  Platform,
  Modal,
  FlatList,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Spinner } from '@/src/components/ui/Spinner';

import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { CreateTransactionSchema } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { AiService } from '@/src/services/ai.service';
import { CategoryService } from '@/src/services/category.service';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import type { Category, PaymentMethod } from '@fiaka/shared';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const ITEM_HEIGHT = 44;

export default function NewTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tipo?: string; scan?: string }>();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const today = new Date();
  const [tipo, setTipo] = useState<'ingreso' | 'egreso'>(params.tipo === 'ingreso' ? 'ingreso' : 'egreso');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [day, setDay] = useState(today.getDate());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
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
  const subRowOpacity = useSharedValue(0);
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrDetected, setOcrDetected] = useState<number | null>(null);

  useEffect(() => {
    loadCategories();
    if (user) PaymentMethodService.getForUser(user.id).then(setPaymentMethods).catch(() => {});
    if (params.scan === 'true') handleScan();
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
    transform: [{ translateY: (1 - subRowOpacity.value) * 8 }],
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
      if (subs.length > 0) subRowOpacity.value = withTiming(1, { duration: 220 });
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

  async function handleScan() {
    const result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.8 });
    if (!result.canceled && result.assets[0]?.base64) {
      setOcrLoading(true);
      try {
        const ocrResult = await AiService.extractFromReceipt(result.assets[0].base64);
        if (ocrResult.monto_detectado && ocrResult.confianza > 0.8) {
          setMonto(String(ocrResult.monto_detectado));
          setOcrDetected(ocrResult.monto_detectado);
        }
      } catch {
        Alert.alert('OCR', 'No se pudo procesar la imagen automáticamente');
      } finally {
        setOcrLoading(false);
      }
    }
  }

  async function handleSave() {
    if (!categoriaId) {
      Alert.alert('Error', 'Seleccioná una categoría');
      return;
    }
    const montoNum = parseFloat(monto.replace(',', '.'));
    if (isNaN(montoNum) || montoNum <= 0) {
      Alert.alert('Error', 'Ingresá un monto válido');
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

  const formattedDate = `${String(day).padStart(2, '0')} ${MONTHS[month]} ${year}`;
  const s = styles(colors);

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.closeButton}>
          <Text style={{ fontSize: 20, color: colors.textSecondary }}>✕</Text>
        </Pressable>
        <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Nueva transacción</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Tipo toggle */}
        <View style={s.typeToggle}>
          {(['egreso', 'ingreso'] as const).map((t) => (
            <Pressable
              key={t}
              style={[s.typeButton, tipo === t && { backgroundColor: t === 'ingreso' ? colors.income : colors.expense }]}
              onPress={() => setTipo(t)}
            >
              <Text style={[Typography.headingSmall, { color: tipo === t ? '#fff' : colors.textSecondary }]}>
                {t === 'ingreso' ? '💰 Ingreso' : '💸 Egreso'}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Monto */}
        <View style={[s.amountContainer, { borderColor: tipo === 'ingreso' ? colors.income : colors.expense }]}>
          <Text style={[Typography.headingMedium, { color: colors.textSecondary }]}>
            {{ ARS: '$', USD: 'US$', BRL: 'R$', CLP: 'CL$', COP: 'CO$', UYU: '$U', PEN: 'S/', GBP: '£' }[user?.moneda_preferida ?? 'ARS'] ?? '$'}
          </Text>
          <TextInput
            style={s.amountInput}
            placeholder="0.00"
            placeholderTextColor={colors.textTertiary}
            value={monto}
            onChangeText={setMonto}
            keyboardType="decimal-pad"
            autoFocus={params.scan !== 'true'}
            onBlur={() => {}}
          />
          <Pressable style={s.scanButton} onPress={handleScan}>
            {ocrLoading ? <Spinner color={colors.primary} /> : <Text style={{ fontSize: 20 }}>📷</Text>}
          </Pressable>
        </View>

        {ocrDetected !== null && (
          <View style={[s.ocrBadge, { backgroundColor: colors.primaryLight }]}>
            <Text style={[Typography.caption, { color: colors.primary }]}>
              ✨ Monto detectado automáticamente: ${ocrDetected}
            </Text>
          </View>
        )}

        {/* Descripción */}
        <TextInput
          style={s.input}
          placeholder="Descripción (opcional)"
          placeholderTextColor={colors.textTertiary}
          value={descripcion}
          onChangeText={setDescripcion}
            onBlur={() => {}}
        />

        {/* Fecha */}
        <Pressable
          style={[s.input, s.dateRow]}
          onPress={() => setShowDatePicker(true)}
          activeOpacity={0.7}
        >
          <Text style={{ fontSize: 18 }}>📅</Text>
          <Text style={[Typography.bodyLarge, { color: colors.textPrimary, flex: 1 }]}>{formattedDate}</Text>
          <Text style={[Typography.caption, { color: colors.textTertiary }]}>Cambiar</Text>
        </Pressable>

        {/* Categorías */}
        <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>Categoría</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll}>
          {categories.map((cat) => (
            <Pressable
              key={cat.id}
              style={[s.categoryChip, { borderColor: cat.color }, selectedParentId === cat.id && { backgroundColor: cat.color }]}
              onPress={() => handleCategorySelect(cat)}
            >
              <Text style={{ fontSize: 14 }}>{cat.icono}</Text>
              <Text style={[Typography.label, { color: selectedParentId === cat.id ? '#fff' : cat.color }]}>{cat.nombre}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Subcategorías */}
        {subcategories.length > 0 && (
          <Animated.View style={subRowStyle}>
            <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>Subcategoría</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll}>
              {subcategories.map((sub) => {
                const parentColor = categories.find(c => c.id === selectedParentId)?.color ?? colors.primary;
                const active = subcatId === sub.id;
                return (
                  <Pressable
                    key={sub.id}
                    style={[s.categoryChip, s.subcategoryChip, { borderColor: parentColor }, active && { backgroundColor: parentColor }]}
                    onPress={() => handleSubcatSelect(sub)}
                  >
                    <Text style={{ fontSize: 12 }}>{sub.icono}</Text>
                    <Text style={[Typography.label, { color: active ? '#fff' : parentColor, fontSize: 12 }]}>{sub.nombre}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        )}

        {/* Método de pago */}
        {paymentMethods.length > 0 && (
          <>
            <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>
              Método de pago (opcional)
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll}>
              <Pressable
                style={[s.categoryChip, { borderColor: colors.border }, paymentMethodId === null && { backgroundColor: colors.surfaceElevated }]}
                onPress={() => setPaymentMethodId(null)}
              >
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Sin especificar</Text>
              </Pressable>
              {paymentMethods.map((m) => (
                <Pressable
                  key={m.id}
                  style={[s.categoryChip, { borderColor: colors.primary }, paymentMethodId === m.id && { backgroundColor: colors.primary }]}
                  onPress={() => setPaymentMethodId(m.id)}
                >
                  <Text style={[Typography.label, { color: paymentMethodId === m.id ? '#fff' : colors.primary }]}>{m.nombre}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        {/* Recurrente */}
        <View style={s.switchRow}>
          <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>¿Es recurrente?</Text>
          <Switch value={esRecurrente} onValueChange={setEsRecurrente} trackColor={{ true: colors.primary }} />
        </View>
        {esRecurrente && (
          <View style={s.frecuenciaRow}>
            {(['mensual', 'anual'] as const).map((f) => (
              <Pressable
                key={f}
                style={[s.frecuenciaBtn, frecuencia === f && { backgroundColor: colors.primary }]}
                onPress={() => setFrecuencia(f)}
              >
                <Text style={[Typography.label, { color: frecuencia === f ? '#fff' : colors.textSecondary }]}>
                  {f === 'mensual' ? '📅 Mensual' : '📆 Anual'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Compartida */}
        {currentHousehold && (
          <View style={s.switchRow}>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>Compartir con el hogar</Text>
            <Switch value={esCompartida} onValueChange={setEsCompartida} trackColor={{ true: colors.primary }} />
          </View>
        )}

        {/* Guardar */}
        <Pressable
          style={[s.saveButton, { backgroundColor: tipo === 'ingreso' ? colors.income : colors.primary }]}
          onPress={handleSave}
          disabled={isLoading}
          activeOpacity={0.8}
        >
          {isLoading ? <Spinner color="#fff" /> : <Text style={[Typography.headingSmall, { color: '#fff' }]}>Guardar</Text>}
        </Pressable>
      </ScrollView>

      {/* Date picker modal */}
      <DatePickerModal
        visible={showDatePicker}
        day={day}
        month={month}
        year={year}
        onConfirm={(d, m, y) => { setDay(d); setMonth(m); setYear(y); setShowDatePicker(false); }}
        onCancel={() => setShowDatePicker(false)}
        colors={colors}
      />
    </KeyboardAvoidingView>
  );
}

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
  const months = MONTHS;
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 4 + i);

  useEffect(() => {
    if (visible) { setSelDay(day); setSelMonth(month); setSelYear(year); }
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: Spacing[4] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing[4] }}>
            <Pressable onPress={onCancel}>
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Fecha</Text>
            <Pressable onPress={() => onConfirm(selDay, selMonth, selYear)}>
              <Text style={[Typography.bodyMedium, { color: colors.primary }]}>Listo</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', height: ITEM_HEIGHT * 5 }}>
            <PickerColumn
              data={days}
              selected={selDay}
              onSelect={setSelDay}
              renderItem={(d) => String(d).padStart(2, '0')}
              colors={colors}
            />
            <PickerColumn
              data={months.map((m, i) => i)}
              selected={selMonth}
              onSelect={setSelMonth}
              renderItem={(i) => MONTHS[i] ?? ''}
              colors={colors}
            />
            <PickerColumn
              data={years}
              selected={selYear}
              onSelect={setSelYear}
              renderItem={(y) => String(y)}
              colors={colors}
            />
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
          <Text style={[
            Typography.bodyLarge,
            { color: item === selected ? colors.primary : colors.textTertiary, fontWeight: item === selected ? '700' : '400' },
          ]}>
            {renderItem(item)}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      padding: Spacing[4], paddingTop: Spacing[5],
      borderBottomWidth: 1, borderBottomColor: colors.border,
    },
    closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 40 },
    typeToggle: {
      flexDirection: 'row', backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg, padding: 4, gap: 4,
    },
    typeButton: { flex: 1, alignItems: 'center', padding: Spacing[3], borderRadius: BorderRadius.md },
    amountContainer: {
      flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg, padding: Spacing[4], borderWidth: 2, ...Shadow.sm,
    },
    amountInput: { flex: 1, ...Typography.displayMedium, color: colors.textPrimary, marginLeft: Spacing[2] },
    scanButton: { padding: Spacing[2] },
    ocrBadge: { padding: Spacing[2], borderRadius: BorderRadius.sm, alignItems: 'center' },
    input: {
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
      borderRadius: BorderRadius.md, padding: Spacing[4], ...Typography.bodyLarge, color: colors.textPrimary,
    },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3] },
    chipScroll: { marginBottom: Spacing[2] },
    categoryChip: {
      flexDirection: 'row', alignItems: 'center', gap: Spacing[2],
      paddingHorizontal: Spacing[3], paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full, borderWidth: 1.5, marginRight: Spacing[2],
    },
    subcategoryChip: {
      paddingHorizontal: Spacing[2], paddingVertical: 5,
    },
    switchRow: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      backgroundColor: colors.surface, padding: Spacing[4], borderRadius: BorderRadius.md,
    },
    frecuenciaRow: {
      flexDirection: 'row', gap: Spacing[2], marginTop: -Spacing[2],
    },
    frecuenciaBtn: {
      flex: 1, alignItems: 'center', padding: Spacing[3],
      borderRadius: BorderRadius.md, backgroundColor: colors.surfaceElevated,
    },
    saveButton: {
      padding: Spacing[4], borderRadius: BorderRadius.lg, alignItems: 'center', marginTop: Spacing[2],
    },
  });

