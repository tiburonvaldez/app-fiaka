import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  SectionList,
  StyleSheet,
  Pressable,
  TextInput,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useFocusEffect, useRouter } from 'expo-router';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

type TxWithCategory = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  es_compartida: boolean;
  categories: { nombre: string; icono: string; color: string } | null;
};

type Section = { title: string; data: TxWithCategory[] };
type Filter = 'todos' | 'ingresos' | 'egresos';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function monthRange(year: number, month: number) {
  const from = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const to = `${year}-${String(month + 1).padStart(2, '0')}-${lastDay}`;
  return { from, to };
}

function groupByDate(transactions: TxWithCategory[]): Section[] {
  const map = new Map<string, TxWithCategory[]>();
  for (const t of transactions) {
    const key = t.fecha.slice(0, 10);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(t);
  }
  return Array.from(map.entries()).map(([date, data]) => ({
    title: formatSectionDate(date),
    data,
  }));
}

function formatSectionDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Hoy';
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
  return `${d} de ${MONTHS[m! - 1]}`;
}

export default function PersonalScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();

  const now = useMemo(() => new Date(), []);
  const [selMonth, setSelMonth] = useState(now.getMonth());
  const [selYear, setSelYear] = useState(now.getFullYear());
  const [transactions, setTransactions] = useState<TxWithCategory[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadTransactions = useCallback(async () => {
    if (!user) return;
    const { from, to } = monthRange(selYear, selMonth);
    try {
      const data = await TransactionsService.getPersonal(user.id, { from, to });
      setTransactions(data as TxWithCategory[]);
    } catch { /* silent */ }
    finally { setIsLoading(false); }
  }, [user, selMonth, selYear]);

  useEffect(() => {
    setIsLoading(true);
    loadTransactions();
  }, [loadTransactions]);
  useFocusEffect(useCallback(() => { loadTransactions(); }, [loadTransactions]));

  function prevMonth() {
    if (selMonth === 0) { setSelMonth(11); setSelYear((y) => y - 1); }
    else setSelMonth((m) => m - 1);
  }

  function nextMonth() {
    const isCurrentMonth = selMonth === now.getMonth() && selYear === now.getFullYear();
    if (isCurrentMonth) return;
    if (selMonth === 11) { setSelMonth(0); setSelYear((y) => y + 1); }
    else setSelMonth((m) => m + 1);
  }

  const q = searchQuery.toLowerCase();
  const filtered = useMemo(() =>
    transactions.filter((t) => {
      if (filter === 'ingresos' && t.tipo !== 'ingreso') return false;
      if (filter === 'egresos' && t.tipo !== 'egreso') return false;
      if (q) {
        const inDesc = t.descripcion?.toLowerCase().includes(q) ?? false;
        const inCat = t.categories?.nombre.toLowerCase().includes(q) ?? false;
        if (!inDesc && !inCat) return false;
      }
      return true;
    }),
    [transactions, filter, q]
  );

  const sections = useMemo(() => groupByDate(filtered), [filtered]);

  const { totalIngresos, totalEgresos } = useMemo(() => ({
    totalIngresos: filtered.filter((t) => t.tipo === 'ingreso').reduce((acc, t) => acc + t.monto, 0),
    totalEgresos: filtered.filter((t) => t.tipo === 'egreso').reduce((acc, t) => acc + t.monto, 0),
  }), [filtered]);

  const currency = user?.moneda_preferida ?? 'ARS';
  const isCurrentMonth = selMonth === now.getMonth() && selYear === now.getFullYear();
  const s = useMemo(() => styles(colors), [colors]);

  return (
    <View style={s.container}>
      {/* Barra de búsqueda */}
      <View style={s.searchBar}>
        <TextInput
          style={s.searchInput}
          placeholder="Buscar por descripción o categoría..."
          placeholderTextColor={colors.textTertiary}
          value={searchQuery}
          onChangeText={setSearchQuery}
            onBlur={() => {}}
        />
        <Pressable
          style={s.aiBtn}
          onPress={() => router.push('/(tabs)/historial' as Parameters<typeof router.push>[0])}
        >
          <Text style={[Typography.label, { color: colors.primary }]}>✨ IA</Text>
        </Pressable>
      </View>

      {/* Navegación por mes */}
      <View style={s.monthNav}>
        <Pressable onPress={prevMonth} style={s.monthArrow}>
          <Text style={{ color: colors.textPrimary, fontSize: 18 }}>‹</Text>
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
          {MONTHS[selMonth]} {selYear}
        </Text>
        <Pressable onPress={nextMonth} style={s.monthArrow} disabled={isCurrentMonth}>
          <Text style={{ color: isCurrentMonth ? colors.textTertiary : colors.textPrimary, fontSize: 18 }}>›</Text>
        </Pressable>
      </View>

      {/* Resumen del mes */}
      {!isLoading && filtered.length > 0 && (
        <View style={[s.summary, { backgroundColor: colors.surface }]}>
          <View style={s.summaryItem}>
            <Text style={[Typography.caption, { color: colors.textTertiary }]}>Ingresos</Text>
            <Text style={[Typography.amountSmall, { color: colors.income }]}>
              +{formatCurrency(totalIngresos, currency)}
            </Text>
          </View>
          <View style={s.summaryDivider} />
          <View style={s.summaryItem}>
            <Text style={[Typography.caption, { color: colors.textTertiary }]}>Egresos</Text>
            <Text style={[Typography.amountSmall, { color: colors.expense }]}>
              -{formatCurrency(totalEgresos, currency)}
            </Text>
          </View>
          <View style={s.summaryDivider} />
          <View style={s.summaryItem}>
            <Text style={[Typography.caption, { color: colors.textTertiary }]}>Balance</Text>
            <Text style={[Typography.amountSmall, { color: totalIngresos >= totalEgresos ? colors.income : colors.expense }]}>
              {formatCurrency(totalIngresos - totalEgresos, currency)}
            </Text>
          </View>
        </View>
      )}

      {/* Filtros */}
      <View style={s.filters}>
        {(['todos', 'ingresos', 'egresos'] as Filter[]).map((f) => (
          <Pressable
            key={f}
            style={[s.filterBtn, filter === f && { backgroundColor: colors.primary, borderColor: colors.primary }]}
            onPress={() => setFilter(f)}
          >
            <Text style={[Typography.label, { color: filter === f ? '#fff' : colors.textSecondary }]}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Lista */}
      {isLoading ? (
        <Spinner color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={
            <View style={s.empty}>
              <Text style={{ fontSize: 44, marginBottom: Spacing[3] }}>📭</Text>
              <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[1] }]}>
                {searchQuery ? 'Sin resultados' : `Sin movimientos en ${SHORT_MONTHS[selMonth]}`}
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
                {searchQuery ? 'Probá con otro término de búsqueda' : 'Usá el botón + para agregar una transacción'}
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text style={[Typography.label, s.sectionHeader]}>{section.title}</Text>
          )}
          renderItem={({ item }) => (
            <Pressable
              style={[s.row, { backgroundColor: colors.surface }]}
              onPress={() => router.push(`/transaction/${item.id}` as Parameters<typeof router.push>[0])}
              activeOpacity={0.7}
            >
              <View style={[s.icon, { backgroundColor: item.tipo === 'ingreso' ? colors.incomeLight : colors.expenseLight }]}>
                <Text style={{ fontSize: 20 }}>
                  {item.categories?.icono ?? (item.tipo === 'ingreso' ? '💰' : '💸')}
                </Text>
              </View>

              <View style={s.info}>
                <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.descripcion ?? item.categories?.nombre ?? 'Sin descripción'}
                </Text>
                <View style={s.infoRow}>
                  {item.categories && (
                    <View style={[s.catBadge, { backgroundColor: item.categories.color + '20' }]}>
                      <Text style={[Typography.caption, { color: item.categories.color }]}>
                        {item.categories.nombre}
                      </Text>
                    </View>
                  )}
                  {item.es_compartida && (
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>🏠</Text>
                  )}
                </View>
              </View>

              <Text style={[Typography.amountSmall, { color: item.tipo === 'ingreso' ? colors.income : colors.expense }]}>
                {item.tipo === 'egreso' ? '-' : '+'}{formatCurrency(item.monto, item.moneda as Parameters<typeof formatCurrency>[1])}
              </Text>
            </Pressable>
          )}
          ItemSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
          SectionSeparatorComponent={() => <View style={{ height: Spacing[2] }} />}
        />
      )}
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    searchBar: {
      flexDirection: 'row',
      margin: Spacing[4],
      marginBottom: Spacing[2],
      gap: Spacing[2],
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[3],
      borderWidth: 1,
      borderColor: colors.border,
      ...Typography.bodyMedium,
      color: colors.textPrimary,
    },
    aiBtn: {
      backgroundColor: colors.primaryLight,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[3],
      justifyContent: 'center',
    },

    monthNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[2],
    },
    monthArrow: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },

    summary: {
      flexDirection: 'row',
      marginHorizontal: Spacing[4],
      borderRadius: BorderRadius.lg,
      padding: Spacing[3],
      marginBottom: Spacing[2],
    },
    summaryItem: { flex: 1, alignItems: 'center', gap: 2 },
    summaryDivider: { width: 1, backgroundColor: colors.border },

    filters: {
      flexDirection: 'row',
      paddingHorizontal: Spacing[4],
      gap: Spacing[2],
      marginBottom: Spacing[2],
    },
    filterBtn: {
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },

    list: { paddingHorizontal: Spacing[4], paddingBottom: 24 },

    sectionHeader: {
      color: colors.textTertiary,
      letterSpacing: 0.3,
      marginTop: Spacing[3],
      marginBottom: Spacing[2],
    },

    empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: Spacing[6], gap: Spacing[2] },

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
    info: { flex: 1, gap: 3 },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    catBadge: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
      borderRadius: BorderRadius.sm,
    },
  });

