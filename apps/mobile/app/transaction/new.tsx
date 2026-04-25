import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { CreateTransactionSchema } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { AiService } from '@/src/services/ai.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { supabase } from '@/src/services/supabase';
import type { Category } from '@fiaka/shared';

export default function NewTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tipo?: string; scan?: string }>();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const [tipo, setTipo] = useState<'ingreso' | 'egreso'>(params.tipo === 'ingreso' ? 'ingreso' : 'egreso');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0] ?? '');
  const [esCompartida, setEsCompartida] = useState(false);
  const [esRecurrente, setEsRecurrente] = useState(false);
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrDetected, setOcrDetected] = useState<number | null>(null);

  useEffect(() => {
    loadCategories();
    if (params.scan === 'true') handleScan();
  }, []);

  async function loadCategories() {
    const { data } = await supabase
      .from('categories')
      .select('*')
      .eq('tipo', tipo)
      .eq('archivada', false);
    setCategories((data as Category[]) ?? []);
  }

  useEffect(() => { loadCategories(); }, [tipo]);

  async function handleScan() {
    const result = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.8,
    });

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

    const input = {
      tipo,
      monto: montoNum,
      moneda: user?.moneda_preferida ?? 'ARS' as const,
      categoria_id: categoriaId,
      fecha,
      descripcion: descripcion || null,
      es_recurrente: esRecurrente,
      recurrencia_config: esRecurrente ? { frecuencia: 'mensual' as const, dia_del_mes: new Date(fecha).getDate() } : null,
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
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.closeButton}>
          <Text style={{ fontSize: 20, color: colors.textSecondary }}>✕</Text>
        </TouchableOpacity>
        <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>
          Nueva transacción
        </Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.typeToggle}>
          {(['egreso', 'ingreso'] as const).map((t) => (
            <TouchableOpacity
              key={t}
              style={[
                s.typeButton,
                tipo === t && {
                  backgroundColor: t === 'ingreso' ? colors.income : colors.expense,
                },
              ]}
              onPress={() => setTipo(t)}
            >
              <Text style={[
                Typography.headingSmall,
                { color: tipo === t ? '#fff' : colors.textSecondary },
              ]}>
                {t === 'ingreso' ? '💰 Ingreso' : '💸 Egreso'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.amountContainer}>
          <Text style={[Typography.headingMedium, { color: colors.textSecondary }]}>$</Text>
          <TextInput
            style={s.amountInput}
            placeholder="0.00"
            placeholderTextColor={colors.textTertiary}
            value={monto}
            onChangeText={setMonto}
            keyboardType="decimal-pad"
            autoFocus={params.scan !== 'true'}
          />
          <TouchableOpacity style={s.scanButton} onPress={handleScan}>
            {ocrLoading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={{ fontSize: 20 }}>📷</Text>
            )}
          </TouchableOpacity>
        </View>

        {ocrDetected !== null && (
          <View style={[s.ocrBadge, { backgroundColor: colors.primaryLight }]}>
            <Text style={[Typography.caption, { color: colors.primary }]}>
              ✨ Monto detectado automáticamente: ${ocrDetected}
            </Text>
          </View>
        )}

        <TextInput
          style={s.input}
          placeholder="Descripción (opcional)"
          placeholderTextColor={colors.textTertiary}
          value={descripcion}
          onChangeText={setDescripcion}
        />

        <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>
          Categoría
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.categoriesScroll}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[
                s.categoryChip,
                { borderColor: cat.color },
                categoriaId === cat.id && { backgroundColor: cat.color },
              ]}
              onPress={() => setCategoriaId(cat.id)}
            >
              <Text style={{ fontSize: 16 }}>
                {categoriaId === cat.id ? '✓' : '○'}
              </Text>
              <Text style={[
                Typography.label,
                { color: categoriaId === cat.id ? '#fff' : cat.color },
              ]}>
                {cat.nombre}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.switchRow}>
          <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
            ¿Es recurrente?
          </Text>
          <Switch
            value={esRecurrente}
            onValueChange={setEsRecurrente}
            trackColor={{ true: colors.primary }}
          />
        </View>

        {currentHousehold && (
          <View style={s.switchRow}>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              Compartir con el hogar
            </Text>
            <Switch
              value={esCompartida}
              onValueChange={setEsCompartida}
              trackColor={{ true: colors.primary }}
            />
          </View>
        )}

        <TouchableOpacity
          style={[s.saveButton, { backgroundColor: tipo === 'ingreso' ? colors.income : colors.primary }]}
          onPress={handleSave}
          disabled={isLoading}
          activeOpacity={0.8}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={[Typography.headingSmall, { color: '#fff' }]}>Guardar</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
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
      paddingTop: Spacing[5],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 40 },
    typeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg,
      padding: 4,
      gap: 4,
    },
    typeButton: {
      flex: 1,
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
    amountContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      borderWidth: 2,
      borderColor: colors.primary,
      ...Shadow.sm,
    },
    amountInput: {
      flex: 1,
      ...Typography.displayMedium,
      color: colors.textPrimary,
      marginLeft: Spacing[2],
    },
    scanButton: { padding: Spacing[2] },
    ocrBadge: {
      padding: Spacing[2],
      borderRadius: BorderRadius.sm,
      alignItems: 'center',
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
    },
    categoriesScroll: { marginBottom: Spacing[2] },
    categoryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[2],
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
      borderWidth: 1.5,
      marginRight: Spacing[2],
    },
    switchRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: colors.surface,
      padding: Spacing[4],
      borderRadius: BorderRadius.md,
    },
    saveButton: {
      padding: Spacing[4],
      borderRadius: BorderRadius.lg,
      alignItems: 'center',
      marginTop: Spacing[2],
    },
  });
