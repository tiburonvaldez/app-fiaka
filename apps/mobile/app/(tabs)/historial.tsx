import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { AiService } from '@/src/services/ai.service';
import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTransactionsStore } from '@/src/stores/transactions.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { formatCurrency } from '@fiaka/shared';
import type { Transaction } from '@fiaka/shared';

export default function HistorialScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [query, setQuery] = useState('');
  const [aiQuery, setAiQuery] = useState('');
  const [results, setResults] = useState<Transaction[]>([]);
  const [aiResponse, setAiResponse] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [mode, setMode] = useState<'rapida' | 'ia'>('rapida');

  async function handleQuickSearch() {
    if (!query.trim() || !user) return;
    setIsSearching(true);
    try {
      const data = await TransactionsService.getPersonal(user.id);
      const filtered = data.filter((t) =>
        t.descripcion?.toLowerCase().includes(query.toLowerCase()) ||
        String(t.monto).includes(query)
      );
      setResults(filtered as Transaction[]);
    } catch {
      Alert.alert('Error', 'No se pudo realizar la búsqueda');
    } finally {
      setIsSearching(false);
    }
  }

  async function handleAiSearch() {
    if (!aiQuery.trim() || !user) return;
    setIsSearching(true);
    try {
      const allTransactions = await TransactionsService.getPersonal(user.id);
      const result = await AiService.searchTransactions(aiQuery, allTransactions as Transaction[]);
      setAiResponse(result.respuesta);
      const filtered = (allTransactions as Transaction[]).filter((t) =>
        result.transacciones_filtradas.includes(t.id)
      );
      setResults(filtered);
    } catch {
      Alert.alert('Error', 'Error en la búsqueda con IA');
    } finally {
      setIsSearching(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Text style={[Typography.headingLarge, { color: colors.textPrimary, padding: Spacing[4], paddingBottom: Spacing[2] }]}>
        Búsqueda
      </Text>

      <View style={s.modeToggle}>
        {(['rapida', 'ia'] as const).map((m) => (
          <TouchableOpacity
            key={m}
            style={[s.modeButton, mode === m && { backgroundColor: colors.primary }]}
            onPress={() => setMode(m)}
          >
            <Text style={[Typography.label, { color: mode === m ? '#fff' : colors.textSecondary }]}>
              {m === 'rapida' ? '🔍 Rápida' : '✨ Con IA'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {mode === 'rapida' ? (
        <View style={s.searchRow}>
          <TextInput
            style={s.input}
            placeholder="Buscar por descripción o monto..."
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleQuickSearch}
            returnKeyType="search"
          />
          <TouchableOpacity style={[s.searchButton, { backgroundColor: colors.primary }]} onPress={handleQuickSearch}>
            <Text style={{ color: '#fff' }}>🔍</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={s.aiContainer}>
          <TextInput
            style={[s.input, s.aiInput]}
            placeholder="Ej: ¿Cuánto gasté en comida el mes pasado?"
            placeholderTextColor={colors.textTertiary}
            value={aiQuery}
            onChangeText={setAiQuery}
            multiline
          />
          <TouchableOpacity
            style={[s.aiButton, { backgroundColor: colors.primary }]}
            onPress={handleAiSearch}
            disabled={isSearching}
          >
            {isSearching ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={[Typography.label, { color: '#fff' }]}>Buscar con IA</Text>
            )}
          </TouchableOpacity>
          {aiResponse !== '' && (
            <View style={[s.aiResponse, { backgroundColor: colors.primaryLight }]}>
              <Text style={[Typography.bodyMedium, { color: colors.primary }]}>{aiResponse}</Text>
            </View>
          )}
        </View>
      )}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={s.list}
        ListEmptyComponent={
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center', paddingTop: Spacing[8] }]}>
            {isSearching ? 'Buscando...' : 'Los resultados aparecen acá'}
          </Text>
        }
        renderItem={({ item }) => (
          <View style={[s.resultRow, { backgroundColor: colors.surface }]}>
            <View style={[s.icon, { backgroundColor: item.tipo === 'ingreso' ? colors.incomeLight : colors.expenseLight }]}>
              <Text>{item.tipo === 'ingreso' ? '💰' : '💸'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                {item.descripcion ?? 'Sin descripción'}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {new Date(item.fecha).toLocaleDateString('es-AR')}
              </Text>
            </View>
            <Text style={[Typography.amountSmall, { color: item.tipo === 'ingreso' ? colors.income : colors.expense }]}>
              {formatCurrency(item.monto, 'ARS')}
            </Text>
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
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
      padding: Spacing[2],
      borderRadius: BorderRadius.md,
    },
    searchRow: { flexDirection: 'row', marginHorizontal: Spacing[4], gap: Spacing[2], marginBottom: Spacing[3] },
    input: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[3],
      ...Typography.bodyMedium,
      color: colors.textPrimary,
    },
    searchButton: { padding: Spacing[3], borderRadius: BorderRadius.md, justifyContent: 'center' },
    aiContainer: { marginHorizontal: Spacing[4], gap: Spacing[3], marginBottom: Spacing[3] },
    aiInput: { flex: undefined, minHeight: 80, textAlignVertical: 'top' },
    aiButton: { padding: Spacing[3], borderRadius: BorderRadius.md, alignItems: 'center' },
    aiResponse: { padding: Spacing[3], borderRadius: BorderRadius.md },
    list: { padding: Spacing[4], paddingTop: 0 },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
    },
    icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  });
