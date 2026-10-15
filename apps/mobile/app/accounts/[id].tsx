import { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';

import { AccountsService, type AccountBalance, type Ledger, type LedgerRow } from '@/src/services/accounts.service';
import { AdjustBalanceModal } from '@/src/components/home/AdjustBalanceModal';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { Typography, FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import { bankById } from '@/src/constants/banks';

// Vista de una cuenta (efectivo, banco o ahorro): saldo de hoy, el mes
// navegable y cada movimiento con el saldo que quedó después — como el
// resumen del banco, para poder compararlo con la app del banco.
// Las tarjetas de crédito tienen su propia pantalla (cards/[id]).

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const pad = (n: number) => String(n).padStart(2, '0');

function monthRange(year: number, month: number) {
  const last = new Date(year, month + 1, 0).getDate();
  return { from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(last)}` };
}

function dayLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  return `${WEEKDAYS[date.getDay()]} ${d} de ${MONTHS[m - 1]!.toLowerCase()}`.toUpperCase();
}

const money = (n: number) => formatCurrency(Math.abs(n), 'ARS');

type DayGroup = { fecha: string; rows: LedgerRow[] };

type RowVisual = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string;
  iconBg: string;
  title: string;
  sub: string | null;
  amountColor: string;
};

/** Más nuevo arriba, agrupado por día. */
function groupByDay(rows: LedgerRow[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const r of [...rows].reverse()) {
    const last = groups[groups.length - 1];
    if (last && last.fecha === r.fecha) last.rows.push(r);
    else groups.push({ fecha: r.fecha, rows: [r] });
  }
  return groups;
}

export default function AccountDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [account, setAccount] = useState<AccountBalance | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [adjusting, setAdjusting] = useState(false);

  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { from, to } = monthRange(year, month);
      const [balances, l] = await Promise.all([AccountsService.getBalances(), AccountsService.getLedger(id, from, to)]);
      setAccount(balances.find((b) => b.payment_method_id === id) ?? null);
      setLedger(l);
    } catch {
      notifyError('No se pudo cargar la cuenta');
    } finally {
      setIsLoading(false);
    }
  }, [id, year, month]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  function shiftMonth(delta: number) {
    haptics.light();
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  function goNew(tipo: 'ingreso' | 'egreso') {
    router.push(`/transaction/new?tipo=${tipo}&metodo=${id}` as Parameters<typeof router.push>[0]);
  }

  const s = styles(colors);

  if (isLoading && !ledger) {
    return (
      <View style={s.root}>
        <ScreenLoader />
      </View>
    );
  }

  const bank = bankById(account?.banco ?? null);
  const accent = account?.color ?? bank?.color ?? colors.primary;
  const isCash = account?.tipo === 'efectivo';
  const groups = ledger ? groupByDay(ledger.rows) : [];

  function rowVisual(r: LedgerRow): RowVisual {
    if (r.kind === 'ajuste') {
      return {
        icon: 'create-outline', iconColor: colors.textSecondary, iconBg: colors.surfaceElevated,
        title: r.descripcion ?? 'Ajuste de saldo', sub: r.descripcion ? 'No es ingreso ni gasto' : 'Corrección manual · no es ingreso ni gasto', amountColor: colors.textSecondary,
      };
    }
    if (r.kind === 'transferencia') {
      return {
        icon: 'swap-horizontal', iconColor: colors.textSecondary, iconBg: colors.surfaceElevated,
        title: r.descripcion ?? (r.monto < 0 ? `Pago a ${r.contraparte ?? 'otra cuenta'}` : `Desde ${r.contraparte ?? 'otra cuenta'}`),
        sub: 'Entre tus cuentas · no es gasto', amountColor: colors.textSecondary,
      };
    }
    const catColor = r.categoria_color ?? colors.textTertiary;
    return {
      icon: r.categoria_icono ? resolveCategoryIcon(r.categoria_icono) : (r.tipo === 'ingreso' ? 'arrow-up' : 'arrow-down'),
      iconColor: r.categoria_color ? iconContrastColor(r.categoria_color) : colors.textSecondary,
      iconBg: catColor + '26',
      title: r.descripcion ?? r.categoria ?? 'Sin descripción',
      sub: r.descripcion ? r.categoria : null,
      amountColor: r.monto >= 0 ? colors.income : colors.expense,
    };
  }

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} style={s.headerSide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Cuenta</Text>
        <Pressable
          onPress={() => { haptics.light(); setAdjusting(true); }}
          style={[s.headerSide, { alignItems: 'flex-end' }]}
          hitSlop={10}
          disabled={!account}
          accessibilityRole="button"
        >
          <Text style={[s.link, { color: colors.primary }]}>Ajustar</Text>
        </Pressable>
      </View>
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}>
        {/* ── Cuenta y saldo de hoy ── */}
        <View style={s.hero}>
          <View style={s.identity}>
            <View style={[s.avatar, { backgroundColor: isCash ? colors.primary : accent }]}>
              {isCash
                ? <Ionicons name="cash-outline" size={20} color="#FFFFFF" />
                : <Text style={s.avatarLetter}>{(bank?.nombre ?? account?.nombre ?? '?')[0]?.toUpperCase()}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.accountName, { color: colors.textPrimary }]} numberOfLines={1}>{account?.nombre ?? 'Cuenta'}</Text>
              <Text style={[s.accountSub, { color: colors.textSecondary }]} numberOfLines={1}>
                {isCash ? 'Efectivo' : bank?.nombre ?? 'Cuenta'}
              </Text>
            </View>
          </View>
          <Text style={[s.overline, { color: colors.textTertiary }]}>SALDO HOY</Text>
          <Text style={[s.balance, { color: (account?.saldo ?? 0) < 0 ? colors.expense : colors.textPrimary }]}>
            {(account?.saldo ?? 0) < 0 ? '−' : ''}{money(account?.saldo ?? 0)}
          </Text>
        </View>
        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Mes ── */}
        <View style={s.monthNav}>
          <Pressable onPress={() => shiftMonth(-1)} style={s.monthArrow} hitSlop={8} accessibilityLabel="Mes anterior">
            <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
          </Pressable>
          <Text style={[s.monthLabel, { color: colors.textPrimary }]}>{MONTHS[month]} {year}</Text>
          <Pressable onPress={() => shiftMonth(1)} style={s.monthArrow} hitSlop={8} disabled={isCurrentMonth} accessibilityLabel="Mes siguiente">
            <Ionicons name="chevron-forward" size={18} color={isCurrentMonth ? colors.border : colors.textPrimary} />
          </Pressable>
        </View>

        {ledger && (
          <View style={[s.summary, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <View style={s.stat}>
              <Text style={[s.overline, { color: colors.textTertiary }]}>ENTRÓ</Text>
              <Text style={[s.statValue, { color: colors.income }]}>{ledger.entro > 0 ? '+' : ''}{money(ledger.entro)}</Text>
            </View>
            <View style={[s.stat, s.statDivider, { borderColor: colors.border }]}>
              <Text style={[s.overline, { color: colors.textTertiary }]}>SALIÓ</Text>
              <Text style={[s.statValue, { color: colors.expense }]}>{ledger.salio > 0 ? '−' : ''}{money(ledger.salio)}</Text>
            </View>
            <View style={[s.stat, s.statDivider, { borderColor: colors.border }]}>
              <Text style={[s.overline, { color: colors.textTertiary }]}>{isCurrentMonth ? 'SALDO' : 'AL CIERRE'}</Text>
              <Text style={[s.statValue, { color: colors.textPrimary }]}>{ledger.closing < 0 ? '−' : ''}{money(ledger.closing)}</Text>
            </View>
          </View>
        )}

        {/* ── Movimientos por día ── */}
        {groups.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="receipt-outline" size={28} color={colors.textTertiary} />
            <Text style={[s.emptyText, { color: colors.textSecondary }]}>Sin movimientos en {MONTHS[month]!.toLowerCase()}</Text>
          </View>
        ) : (
          groups.map((g) => (
            <View key={g.fecha} style={s.day}>
              <Text style={[s.overline, s.dayLabel, { color: colors.textTertiary }]}>{dayLabel(g.fecha)}</Text>
              {g.rows.map((r) => {
                const v = rowVisual(r);
                const tappable = r.kind === 'movimiento';
                return (
                  <Pressable
                    key={`${r.kind}-${r.id}`}
                    disabled={!tappable}
                    onPress={() => router.push(`/transaction/${r.id}` as Parameters<typeof router.push>[0])}
                    style={({ pressed }) => [s.row, { borderBottomColor: colors.border }, pressed && tappable && { opacity: 0.6 }]}
                  >
                    <View style={[s.iconBox, { backgroundColor: v.iconBg }]}>
                      <Ionicons name={v.icon} size={17} color={v.iconColor} />
                    </View>
                    <View style={s.info}>
                      <Text style={[s.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>{v.title}</Text>
                      <View style={s.subRow}>
                        {v.sub ? <Text style={[s.rowSub, { color: colors.subText }]} numberOfLines={1}>{v.sub}</Text> : null}
                        {r.cuota_numero && r.cantidad_cuotas ? (
                          <Text style={[s.cuota, { color: colors.textSecondary, borderColor: colors.border }]}>{r.cuota_numero}/{r.cantidad_cuotas}</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={s.amounts}>
                      <Text style={[s.amount, { color: v.amountColor }]}>{r.monto >= 0 ? '+' : '−'}{money(r.monto)}</Text>
                      <Text style={[s.after, { color: colors.textTertiary }]}>Saldo {r.saldo < 0 ? '−' : ''}{money(r.saldo)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))
        )}

        {ledger && (
          <Text style={[s.opening, { color: colors.textTertiary }]}>
            Saldo al 1 de {MONTHS[month]!.toLowerCase()}: {ledger.opening < 0 ? '−' : ''}{money(ledger.opening)}
          </Text>
        )}
      </ScrollView>

      {/* ── Cargar con esta cuenta ya elegida ── */}
      <View style={[s.footer, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: 16 + insets.bottom }]}>
        <Pressable
          onPress={() => goNew('ingreso')}
          style={({ pressed }) => [s.footerBtn, { borderColor: colors.income }, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
        >
          <Ionicons name="arrow-up" size={16} color={colors.income} />
          <Text style={[s.footerLabel, { color: colors.income }]}>Ingreso</Text>
        </Pressable>
        <Pressable
          onPress={() => goNew('egreso')}
          style={({ pressed }) => [s.footerBtn, { borderColor: colors.expense, backgroundColor: colors.expense }, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="arrow-down" size={16} color="#FFFFFF" />
          <Text style={[s.footerLabel, { color: '#FFFFFF' }]}>Gasto</Text>
        </Pressable>
      </View>

      <AdjustBalanceModal
        account={adjusting && account ? { id: account.payment_method_id, nombre: account.nombre, saldo: account.saldo ?? 0 } : null}
        onClose={() => setAdjusting(false)}
        onSaved={load}
      />
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14 },
    headerSide: { width: 90 },
    link: { fontSize: 15, fontFamily: FontFamily.semiBold },
    hairline: { height: 0.5 },

    hero: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 22 },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
    avatar: { width: 40, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
    avatarLetter: { color: '#FFFFFF', fontSize: 18, fontFamily: FontFamily.bold },
    accountName: { fontSize: 17, fontFamily: FontFamily.semiBold },
    accountSub: { fontSize: 13, fontFamily: FontFamily.regular, marginTop: 1 },
    overline: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
    balance: { fontSize: 34, fontFamily: FontFamily.bold, letterSpacing: -0.8, marginTop: 4 },

    monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10 },
    monthArrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    monthLabel: { fontSize: 15, fontFamily: FontFamily.semiBold },

    summary: { flexDirection: 'row', marginHorizontal: 20, borderWidth: 0.5, borderRadius: 4 },
    stat: { flex: 1, paddingVertical: 12, paddingHorizontal: 12, gap: 4 },
    statDivider: { borderLeftWidth: 0.5 },
    statValue: { fontSize: 14, fontFamily: FontFamily.bold },

    day: { paddingHorizontal: 20, marginTop: 22 },
    dayLabel: { marginBottom: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 0.5 },
    iconBox: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    info: { flex: 1, gap: 2 },
    rowTitle: { fontSize: 15, fontFamily: FontFamily.medium },
    subRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rowSub: { fontSize: 12, fontFamily: FontFamily.regular, flexShrink: 1 },
    cuota: { fontSize: 11, fontFamily: FontFamily.semiBold, borderWidth: 0.5, borderRadius: 3, paddingHorizontal: 4 },
    amounts: { alignItems: 'flex-end', gap: 2 },
    amount: { fontSize: 15, fontFamily: FontFamily.semiBold },
    after: { fontSize: 11, fontFamily: FontFamily.regular },

    empty: { alignItems: 'center', gap: 8, paddingVertical: 48 },
    emptyText: { fontSize: 14, fontFamily: FontFamily.regular },
    opening: { fontSize: 12, fontFamily: FontFamily.regular, textAlign: 'center', marginTop: 24 },

    footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 0.5 },
    footerBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 4, borderWidth: 1 },
    footerLabel: { fontSize: 15, fontFamily: FontFamily.semiBold },
  });
