import { useState, useCallback, useRef, useMemo, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  FlatList,
  Keyboard,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, parseYMD, resolveCategoryIcon } from '@fiaka/shared';

import { AiService } from '@/src/services/ai.service';
import { TransactionsService } from '@/src/services/transactions.service';
import type { LocalTransaction } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useSyncStore } from '@/src/stores/sync.store';
import { useTheme } from '@/src/hooks/useTheme';
import { openPlans, usePlan } from '@/src/hooks/usePlan';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import { BackLabel } from '@/src/components/ui/BackLabel';

type TxWithCategory = LocalTransaction;

const RESULT_ROW_HEIGHT = 68;
const RESULT_SEPARATOR_HEIGHT = 8;

const ResultRow = memo(function ResultRow({
  item,
  colors,
  onPress,
}: {
  item: TxWithCategory;
  colors: ReturnType<typeof useTheme>['colors'];
  onPress: () => void;
}) {
  const isIngreso = item.tipo === 'ingreso';
  return (
    <Pressable
      style={({ pressed }) => [resultRowStyles.row, { backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
      onPress={onPress}
    >
      <View style={[resultRowStyles.icon, { backgroundColor: isIngreso ? colors.incomeLight : colors.expenseLight }]}>
        <Ionicons
          name={item.categories?.icono ? resolveCategoryIcon(item.categories.icono) : (isIngreso ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline')}
          size={18}
          color={isIngreso ? colors.income : colors.expense}
        />
      </View>
      <View style={resultRowStyles.info}>
        <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
          {item.descripcion ?? item.categories?.nombre ?? 'Sin descripción'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexWrap: 'wrap' }}>
          {item.categories && (
            <View style={[resultRowStyles.badge, { backgroundColor: item.categories.color + '20' }]}>
              <Text style={[Typography.caption, { color: item.categories.color }]}>{item.categories.nombre}</Text>
            </View>
          )}
          <Text style={[Typography.caption, { color: colors.textTertiary }]}>
            {parseYMD(item.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}
          </Text>
          {item.es_compartida && <Ionicons name="home-outline" size={12} color={colors.textTertiary} />}
        </View>
      </View>
      <Text style={[Typography.amountSmall, { color: isIngreso ? colors.income : colors.expense }]}>
        {isIngreso ? '+' : '−'}{formatCurrency(item.monto, item.moneda as Parameters<typeof formatCurrency>[1])}
      </Text>
    </Pressable>
  );
});

const resultRowStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: Spacing[3], borderRadius: BorderRadius.lg, gap: Spacing[3], ...Shadow.sm },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 3 },
  badge: { paddingHorizontal: Spacing[2], paddingVertical: 2, borderRadius: BorderRadius.sm },
});

type SearchMode = 'rapida' | 'ia';

const SUGGESTED_QUERIES = [
  '¿Cuánto gasté en comida este mes?',
  '¿Cuáles son mis mayores gastos?',
  'Mostrá mis ingresos de los últimos 3 meses',
  '¿En qué categoría gasto más?',
];

export default function HistorialScreen() {
  const { colors } = useTheme();
  const { can, historyFrom } = usePlan();
  const router = useRouter();
  const { user } = useAuthStore();

  const { lastSyncedAt } = useSyncStore();
  const [mode, setMode] = useState<SearchMode>('rapida');
  const [query, setQuery] = useState('');
  const [aiQuery, setAiQuery] = useState('');
  const [results, setResults] = useState<TxWithCategory[]>([]);
  const [aiResponse, setAiResponse] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const queryRef = useRef<TextInput>(null);

  const handleQuickSearch = useCallback(async () => {
    const q = query.trim();
    if (!q || !user) return;
    Keyboard.dismiss();
    setIsSearching(true);
    setHasSearched(true);
    try {
      const desde = historyFrom() ?? undefined;
      if (lastSyncedAt) {
        const local = await TransactionsService.searchLocal(user.id, q);
        setResults(desde ? local.filter((t) => t.fecha >= desde) : local);
      } else {
        const data = await TransactionsService.getPersonal(user.id, { from: desde });
        const lower = q.toLowerCase();
        const filtered = (data as TxWithCategory[]).filter((t) => {
          const inDesc = t.descripcion?.toLowerCase().includes(lower) ?? false;
          const inCat = (t.categories as { nombre: string } | null)?.nombre.toLowerCase().includes(lower) ?? false;
          const inMonto = String(t.monto).includes(q);
          return inDesc || inCat || inMonto;
        });
        setResults(filtered);
      }
    } catch {
      notifyError('No se pudo realizar la búsqueda');
    } finally {
      setIsSearching(false);
    }
  }, [query, user, lastSyncedAt, historyFrom]);

  const handleAiSearch = useCallback(async () => {
    const q = aiQuery.trim();
    if (!q || !user) return;
    if (!can('ia')) { openPlans({ motivo: 'ia', pagina: 3 }); return; }
    Keyboard.dismiss();
    setIsSearching(true);
    setAiResponse('');
    setHasSearched(true);
    try {
      const allData = await TransactionsService.getPersonal(user.id);
      const txWithCat = allData as TxWithCategory[];

      const summary = txWithCat.slice(0, 200).map((t) => ({
        id: t.id,
        tipo: t.tipo,
        monto: t.monto,
        moneda: t.moneda,
        fecha: t.fecha,
        descripcion: t.descripcion,
        categoria: t.categories?.nombre ?? null,
      }));

      const result = await AiService.searchTransactions(q, summary);
      setAiResponse(result.respuesta);
      const filtered = txWithCat.filter((t) => result.transacciones_filtradas.includes(t.id));
      setResults(filtered);
    } catch {
      notifyError('Error en la búsqueda con IA. Verificá tu conexión e intentá de nuevo.');
    } finally {
      setIsSearching(false);
    }
  }, [aiQuery, user, can]);

  function handleModeSwitch(m: SearchMode) {
    setMode(m);
    setResults([]);
    setAiResponse('');
    setHasSearched(false);
  }

  const s = useMemo(() => styles(colors), [colors]);

  return (
    <View style={s.container}>
      <View style={{ paddingHorizontal: Spacing[4], paddingTop: Spacing[12], paddingBottom: Spacing[3] }}>
        <Pressable
          onPress={() => router.back()}
          style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing[2] }}
          hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
        >
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Búsqueda</Text>
        {lastSyncedAt && (
          <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: 2 }]}>
            Datos locales · {lastSyncedAt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
          </Text>
        )}
      </View>

      <View style={s.modeToggle}>
        {(['rapida', 'ia'] as const).map((m) => (
          <Pressable
            key={m}
            style={[s.modeButton, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, mode === m && { backgroundColor: colors.primary }]}
            onPress={() => handleModeSwitch(m)}
          >
            <Ionicons
              name={m === 'rapida' ? 'search-outline' : 'sparkles-outline'}
              size={15}
              color={mode === m ? '#fff' : colors.textSecondary}
            />
            <Text style={[Typography.label, { color: mode === m ? '#fff' : colors.textSecondary }]}>
              {m === 'rapida' ? 'Rápida' : 'Con IA'}
            </Text>
          </Pressable>
        ))}
      </View>

      {mode === 'rapida' ? (
        <View style={s.searchRow}>
          <TextInput
            ref={queryRef}
            style={s.input}
            placeholder="Buscar por descripción, categoría o monto..."
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleQuickSearch}
            returnKeyType="search"
            onBlur={() => {}}
          />
          <Pressable
            style={({ pressed }) => [s.searchBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.8 }]}
            onPress={handleQuickSearch}
            disabled={isSearching}
          >
            {isSearching ? <Spinner color="#fff" size={18} /> : <Text style={{ color: '#fff', fontSize: 16 }}>→</Text>}
          </Pressable>
        </View>
      ) : (
        <View style={s.aiSection}>
          <TextInput
            style={[s.input, s.aiInput]}
            placeholder="Ej: ¿Cuánto gasté en comida el mes pasado?"
            placeholderTextColor={colors.textTertiary}
            value={aiQuery}
            onChangeText={setAiQuery}
            multiline
            textAlignVertical="top"
            onBlur={() => {}}
          />
          <Pressable
            style={({ pressed }) => [s.aiBtn, { backgroundColor: colors.primary }, (isSearching || pressed) && { opacity: 0.7 }]}
            onPress={handleAiSearch}
            disabled={isSearching}
          >
            {isSearching ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
                <Spinner color="#fff" size={16} />
                <Text style={[Typography.label, { color: '#fff' }]}>Analizando...</Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
                <Ionicons name="sparkles-outline" size={16} color="#fff" />
                <Text style={[Typography.label, { color: '#fff' }]}>Buscar con IA</Text>
              </View>
            )}
          </Pressable>

          {aiResponse !== '' && (
            <View style={[s.aiResponse, { backgroundColor: colors.primaryLight }]}>
              <Text style={[Typography.caption, { color: colors.primary, marginBottom: 4, fontWeight: '600' }]}>
                Respuesta de la IA
              </Text>
              <Text style={[Typography.bodyMedium, { color: colors.primary }]}>{aiResponse}</Text>
            </View>
          )}

          {!hasSearched && (
            <View style={{ gap: Spacing[2] }}>
              <Text style={[Typography.caption, { color: colors.textTertiary }]}>Sugerencias</Text>
              {SUGGESTED_QUERIES.map((sq) => (
                <Pressable
                  key={sq}
                  style={({ pressed }) => [s.suggestion, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
                  onPress={() => setAiQuery(sq)}
                >
                  <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>{sq}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled"
        getItemLayout={(_, index) => ({
          length: RESULT_ROW_HEIGHT,
          offset: (RESULT_ROW_HEIGHT + RESULT_SEPARATOR_HEIGHT) * index,
          index,
        })}
        ListHeaderComponent={
          hasSearched && !isSearching && results.length > 0 ? (
            <Text style={[Typography.caption, { color: colors.textTertiary, marginBottom: Spacing[3] }]}>
              {results.length} resultado{results.length !== 1 ? 's' : ''}
            </Text>
          ) : null
        }
        ListEmptyComponent={
          hasSearched && !isSearching ? (
            <View style={s.empty}>
              <Ionicons name="search-outline" size={36} color={colors.textTertiary} style={{ marginBottom: Spacing[2] }} />
              <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: 4 }]}>
                Sin resultados
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
                Probá con otro término
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <ResultRow
            item={item}
            colors={colors}
            onPress={() => router.push(`/transaction/${item.id}` as Parameters<typeof router.push>[0])}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: RESULT_SEPARATOR_HEIGHT }} />}
      />
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    modeToggle: {
      flexDirection: 'row',
      marginHorizontal: Spacing[4],
      marginBottom: Spacing[3],
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg,
      padding: 4,
      gap: 4,
    },
    modeButton: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.md,
    },
    searchRow: {
      flexDirection: 'row',
      marginHorizontal: Spacing[4],
      marginBottom: Spacing[2],
      gap: Spacing[2],
    },
    input: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[4],
      ...Typography.bodyMedium,
      fontSize: 16,
      color: colors.textPrimary,
    },
    searchBtn: {
      width: 48,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    aiSection: {
      marginHorizontal: Spacing[4],
      marginBottom: Spacing[2],
      gap: Spacing[3],
    },
    aiInput: {
      flex: undefined,
      minHeight: 80,
    },
    aiBtn: {
      paddingVertical: Spacing[3],
      borderRadius: BorderRadius.md,
      alignItems: 'center',
    },
    aiResponse: {
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
    suggestion: {
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
      borderWidth: 1,
    },
    list: {
      padding: Spacing[4],
      paddingTop: Spacing[2],
      flexGrow: 1,
    },
    empty: {
      alignItems: 'center',
      paddingTop: Spacing[8],
    },
  });
