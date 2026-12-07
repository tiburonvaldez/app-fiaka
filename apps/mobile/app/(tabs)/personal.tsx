import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  SectionList,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Platform,
} from 'react-native';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useTheme } from '@/src/hooks/useTheme';
import { openPlans, usePlan } from '@/src/hooks/usePlan';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily, Typography, Spacing } from '@/src/theme';

type TxWithCategory = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  es_compartida: boolean;
  cuota_numero: number | null;
  payment_method_id: string | null;
  installment_plans: { cantidad_cuotas: number } | null;
  categories: { nombre: string; icono: string; color: string } | null;
  payment_methods: { nombre: string; tipo: string; banco: string | null; color: string | null } | null;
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
  const { colors, isDark } = useTheme();
  const { limit } = usePlan();
  // Chip activo: oscuro en modo claro; en modo oscuro, verde (con textPrimary
  // quedaba una barra casi blanca con el texto crema invisible encima).
  const chipActiveBg = isDark ? colors.primary : colors.textPrimary;
  const router = useRouter();
  const { user } = useAuthStore();
  const openSidebar = useSidebarStore(s => s.open);
  const haptics = useHaptics();

  const now = useMemo(() => new Date(), []);
  const [selMonth, setSelMonth] = useState(now.getMonth());
  const [selYear, setSelYear] = useState(now.getFullYear());
  const [transactions, setTransactions] = useState<TxWithCategory[]>([]);
  const [filter, setFilter] = useState<Filter>('todos');
  const [paymentFilter, setPaymentFilter] = useState<string>('todos');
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

  // Un método de pago filtrado puede no existir en el mes nuevo — evita
  // quedarse con un filtro activo que silenciosamente no matchea nada.
  useEffect(() => { setPaymentFilter('todos'); }, [selMonth, selYear]);

  function prevMonth() {
    const back = (now.getFullYear() - selYear) * 12 + now.getMonth() - selMonth;
    if (back + 1 >= limit('historial_meses')) { openPlans({ motivo: 'historial_meses' }); return; }
    if (selMonth === 0) { setSelMonth(11); setSelYear((y) => y - 1); }
    else setSelMonth((m) => m - 1);
  }

  function nextMonth() {
    const isCurrentMonth = selMonth === now.getMonth() && selYear === now.getFullYear();
    if (isCurrentMonth) return;
    if (selMonth === 11) { setSelMonth(0); setSelYear((y) => y + 1); }
    else setSelMonth((m) => m + 1);
  }

  // Opciones del filtro por medio de pago — solo los que realmente aparecen
  // en las transacciones del mes, para no listar tarjetas/métodos sin uso.
  const paymentMethods = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of transactions) {
      if (t.payment_method_id && t.payment_methods) {
        map.set(t.payment_method_id, t.payment_methods.nombre);
      }
    }
    return Array.from(map, ([id, nombre]) => ({ id, nombre }));
  }, [transactions]);

  const q = searchQuery.toLowerCase();
  // Medio de pago + búsqueda (sin el filtro de tipo): base de los totales.
  const baseFiltered = useMemo(() =>
    transactions.filter((t) => {
      if (paymentFilter !== 'todos' && t.payment_method_id !== paymentFilter) return false;
      if (q) {
        const inDesc = t.descripcion?.toLowerCase().includes(q) ?? false;
        const inCat = t.categories?.nombre.toLowerCase().includes(q) ?? false;
        if (!inDesc && !inCat) return false;
      }
      return true;
    }),
    [transactions, paymentFilter, q]
  );

  const filtered = useMemo(() =>
    baseFiltered.filter((t) => {
      if (filter === 'ingresos' && t.tipo !== 'ingreso') return false;
      if (filter === 'egresos' && t.tipo !== 'egreso') return false;
      return true;
    }),
    [baseFiltered, filter]
  );

  const sections = useMemo(() => groupByDate(filtered), [filtered]);

  const { totalIngresos, totalEgresos } = useMemo(() => ({
    totalIngresos: baseFiltered.filter((t) => t.tipo === 'ingreso').reduce((acc, t) => acc + t.monto, 0),
    totalEgresos: baseFiltered.filter((t) => t.tipo === 'egreso').reduce((acc, t) => acc + t.monto, 0),
  }), [baseFiltered]);

  const currency = user?.moneda_preferida ?? 'ARS';
  const isCurrentMonth = selMonth === now.getMonth() && selYear === now.getFullYear();
  const s = useMemo(() => styles(colors), [colors]);

  return (
    <View style={s.container}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <View style={s.header}>
        <Pressable
          style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.5 }]}
          onPress={() => { haptics.light(); openSidebar(); }}
          hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
        >
          <View style={[s.hamburgerLine, { backgroundColor: colors.textPrimary }]} />
          <View style={[s.hamburgerLine, { width: 14, backgroundColor: colors.textPrimary }]} />
          <View style={[s.hamburgerLine, { width: 10, backgroundColor: colors.textPrimary }]} />
        </Pressable>
        <Text style={[s.headerTitle, { color: colors.textPrimary }]}>Movimientos</Text>
        <View style={{ width: 20 }} />
      </View>

      {/* ── Search bar ─────────────────────────────────────────────────── */}
      <View style={s.searchBar}>
        <TextInput
          style={s.searchInput}
          placeholder="Buscar por descripción o categoría..."
          placeholderTextColor={colors.textTertiary}
          value={searchQuery}
          onChangeText={setSearchQuery}
          onBlur={() => {}}
        />
      </View>

      {/* ── Month nav ──────────────────────────────────────────────────── */}
      <View style={s.monthNav}>
        <Pressable onPress={prevMonth} style={s.monthArrow} hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </Pressable>
        <Text style={[s.monthLabel, { color: colors.textPrimary }]}>
          {MONTHS[selMonth]} {selYear}
        </Text>
        <Pressable onPress={nextMonth} style={s.monthArrow} disabled={isCurrentMonth} hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <Ionicons name="chevron-forward" size={18} color={isCurrentMonth ? colors.textTertiary : colors.textPrimary} />
        </Pressable>
      </View>

      {/* ── Resumen que filtra ─────────────────────────────────────────────
          Las tres cajitas son el filtro: tocar Ingresos o Egresos muestra solo
          esos movimientos; Balance muestra todo. La elegida se pinta. */}
      {!isLoading && transactions.length > 0 && (
        <View style={s.summary}>
          {([
            { id: 'todos', label: 'BALANCE', icon: 'swap-vertical', value: totalIngresos - totalEgresos, color: colors.primary, bg: colors.primaryLight },
            { id: 'ingresos', label: 'INGRESOS', icon: 'arrow-up', value: totalIngresos, color: colors.income, bg: colors.incomeLight },
            { id: 'egresos', label: 'EGRESOS', icon: 'arrow-down', value: totalEgresos, color: colors.expense, bg: colors.expenseLight },
          ] as const).map((opt) => {
            const active = filter === opt.id;
            const valueColor = opt.id === 'todos'
              ? (opt.value >= 0 ? colors.income : colors.expense)
              : opt.color;
            const sign = opt.id === 'ingresos' ? '+' : opt.id === 'egresos' ? '−' : '';
            return (
              <Pressable
                key={opt.id}
                onPress={() => { haptics.light(); setFilter(opt.id); }}
                style={({ pressed }) => [
                  s.summaryItem,
                  {
                    backgroundColor: active ? opt.bg : colors.surface,
                    borderColor: active ? opt.color : colors.border,
                  },
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <View style={s.summaryHead}>
                  <Ionicons name={opt.icon} size={12} color={active ? opt.color : colors.textTertiary} />
                  <Text style={[s.summaryOverline, { color: active ? opt.color : colors.textTertiary }]}>{opt.label}</Text>
                </View>
                <Text style={[s.summaryAmount, { color: valueColor }]} numberOfLines={1} adjustsFontSizeToFit>
                  {sign}{formatCurrency(Math.abs(opt.value), currency)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* ── Filter by payment method ───────────────────────────────────── */}
      {paymentMethods.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.filters}
          style={s.paymentFilters}
        >
          {[{ id: 'todos', nombre: 'Todos los medios' }, ...paymentMethods].map((pm) => (
            <Pressable
              key={pm.id}
              style={[
                s.filterBtn,
                { borderColor: paymentFilter === pm.id ? chipActiveBg : colors.border },
                paymentFilter === pm.id ? { backgroundColor: chipActiveBg } : { backgroundColor: colors.surface },
              ]}
              onPress={() => setPaymentFilter(pm.id)}
            >
              <Text style={[s.filterLabel, { color: paymentFilter === pm.id ? (isDark ? '#FFFFFF' : colors.background) : colors.textSecondary }]}>
                {pm.nombre}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* ── List ───────────────────────────────────────────────────────── */}
      {isLoading ? (
        <ScreenLoader />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={
            <View style={s.empty}>
              <Ionicons name="receipt-outline" size={44} color={colors.textTertiary} style={{ marginBottom: Spacing[3] }} />
              <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>
                {searchQuery ? 'Sin resultados' : `Sin movimientos en ${SHORT_MONTHS[selMonth]}`}
              </Text>
              <Text style={[s.emptySubtitle, { color: colors.textSecondary }]}>
                {searchQuery ? 'Probá con otro término de búsqueda' : 'Usá el botón + para agregar una transacción'}
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text style={[s.sectionHeader, { color: colors.textTertiary }]}>{section.title}</Text>
          )}
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [s.row, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
              onPress={() => router.push(`/transaction/${item.id}` as Parameters<typeof router.push>[0])}
            >
              {/* Category icon */}
              <View style={[s.iconBox, { backgroundColor: (item.categories?.color ?? colors.textTertiary) + '26' }]}>
                {item.categories?.icono ? (
                  <Ionicons
                    name={resolveCategoryIcon(item.categories.icono)}
                    size={18}
                    color={item.categories.color ? iconContrastColor(item.categories.color) : colors.textSecondary}
                  />
                ) : (
                  <Ionicons
                    name={item.tipo === 'ingreso' ? 'cash-outline' : 'card-outline'}
                    size={18}
                    color={colors.textSecondary}
                  />
                )}
              </View>

              {/* Info */}
              <View style={s.info}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.descripcion ?? item.categories?.nombre ?? 'Sin descripción'}
                </Text>
                <View style={s.infoRow}>
                  {(item.categories || item.payment_methods) && (
                    <Text style={[s.rowSub, { color: colors.subText }]} numberOfLines={1}>
                      {[item.categories?.nombre, item.payment_methods?.nombre].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                  {item.es_compartida && (
                    <Ionicons name="home-outline" size={11} color={colors.textTertiary} />
                  )}
                  {/* Progreso de la cuota: deja claro que este gasto se repite */}
                  {item.cuota_numero != null && item.installment_plans && (
                    <View style={[s.cuotaTag, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                      <Text style={[s.cuotaTagText, { color: colors.textSecondary }]}>
                        {`${item.cuota_numero}/${item.installment_plans.cantidad_cuotas}`}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              {/* Amount + chevron */}
              <View style={s.rowRight}>
                <Text style={[s.amount, { color: item.tipo === 'ingreso' ? colors.income : colors.expense }]}>
                  {item.tipo === 'egreso' ? '−' : '+'}{formatCurrency(item.monto, item.moneda as Parameters<typeof formatCurrency>[1])}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
              </View>
            </Pressable>
          )}
          ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
          SectionSeparatorComponent={() => <View style={{ height: 4 }} />}
        />
      )}
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 48,
      paddingBottom: 12,
    },
    menuBtn: { gap: 5, paddingVertical: 4, justifyContent: 'center' },
    hamburgerLine: { width: 20, height: 1.5, borderRadius: 1 },
    headerTitle: { fontSize: 18, fontFamily: FontFamily.semiBold },

    // Search
    searchBar: {
      flexDirection: 'row',
      marginHorizontal: 20,
      marginBottom: 8,
      gap: 8,
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 6,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderWidth: 0.5,
      borderColor: colors.border,
      fontSize: 16,
      fontFamily: FontFamily.regular,
      color: colors.textPrimary,
    },

    // Month nav
    monthNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 10,
    },
    monthArrow: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthLabel: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
    },

    // Summary
    summary: {
      flexDirection: 'row',
      marginHorizontal: 20,
      marginBottom: 10,
      gap: 8,
    },
    summaryItem: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      paddingVertical: 12,
      paddingHorizontal: 6,
      borderRadius: 12,
      borderWidth: 1,
    },
    summaryHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    summaryOverline: {
      fontSize: 11,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1,
    },
    summaryAmount: {
      fontSize: 14,
      fontFamily: FontFamily.bold,
    },

    // Filters
    filters: {
      flexDirection: 'row',
      paddingHorizontal: 20,
      gap: 8,
      marginBottom: 8,
    },
    // Alto mínimo y lineHeight fijos: en Android (Fabric) el texto con
    // numberOfLines dentro del ScrollView horizontal se medía con 16px de alto
    // al redibujar y los chips quedaban vacíos ("se rompe" al tocarlos).
    filterBtn: {
      minHeight: 32,
      justifyContent: 'center',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    filterLabel: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: FontFamily.medium,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },
    paymentFilters: { flexGrow: 0, flexShrink: 0 },

    // List
    list: { paddingHorizontal: 20, paddingBottom: 24 },

    sectionHeader: {
      fontSize: 12,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      marginTop: 14,
      marginBottom: 6,
    },

    // Empty
    empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32, gap: 8 },
    emptyTitle: { fontSize: 15, fontFamily: FontFamily.semiBold, textAlign: 'center' },
    emptySubtitle: { fontSize: 13, fontFamily: FontFamily.regular, textAlign: 'center' },

    // Row
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 6,
      borderWidth: 0.5,
      gap: 10,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: { flex: 1, gap: 2 },
    rowTitle: { fontSize: 15, fontFamily: FontFamily.medium },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    rowSub: { fontSize: 13, fontFamily: FontFamily.regular },
    cuotaTag: {
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 3,
      borderWidth: 0.5,
    },
    cuotaTagText: { fontSize: 12, fontFamily: FontFamily.medium },

    rowRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    amount: {
      fontSize: 14,
      fontFamily: FontFamily.semiBold,
    },
  });
