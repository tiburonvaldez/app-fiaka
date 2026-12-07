import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedValue, withTiming, Easing } from 'react-native-reanimated';

import {
  formatCurrency,
  formatWeekLabel,
  iconContrastColor,
  lastClosedWeekStart,
  parseYMD,
  resolveCategoryIcon,
  today,
  weekdayName,
  weeklyInsights,
  type Currency,
  type CurrencyReport,
  type WeeklyReport,
} from '@fiaka/shared';

import { WeeklyReportService, type ReportScope } from '@/src/services/weeklyReport.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { usePlan } from '@/src/hooks/usePlan';
import { FontFamily, Typography } from '@/src/theme';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { DonutChart, DONUT_COLORS } from '@/src/components/ui/DonutChart';

// Informe semanal: semana cerrada de lunes a domingo, personal y hogar por
// separado, cada moneda por su lado. Los números salen de buildWeeklyReport
// (packages/shared), que tiene los tests.

type Colors = ReturnType<typeof useTheme>['colors'];
const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export default function WeeklyReportScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const params = useLocalSearchParams<{ week?: string }>();
  const week = params.week ?? lastClosedWeekStart(today());
  const { loaded: planLoaded, can } = usePlan();

  // Informes: Premium, Pareja y Familia. Cubre todas las entradas (tarjeta de Inicio, aviso del lunes, historial).
  useEffect(() => {
    if (planLoaded && !can('informes')) router.replace({ pathname: '/planes', params: { motivo: 'informes', pagina: '3' } });
  }, [planLoaded, can, router]);

  const [scopeKind, setScopeKind] = useState<'personal' | 'hogar'>('personal');
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [currency, setCurrency] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const progress = useSharedValue(0);

  const load = useCallback(async () => {
    if (!user) return;
    const scope: ReportScope = scopeKind === 'hogar' && currentHousehold
      ? { kind: 'hogar', householdId: currentHousehold.id }
      : { kind: 'personal', userId: user.id };
    try {
      setError(false);
      const r = await WeeklyReportService.getReport(scope, week, user.moneda_preferida);
      setReport(r);
      setCurrency((c) => (c && r.currencies.some((x) => x.currency === c) ? c : r.currencies[0]?.currency ?? null));
      progress.value = 0;
      progress.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
    } catch {
      setError(true);
    }
    if (week === lastClosedWeekStart(today())) WeeklyReportService.markSeen(week);
  }, [user, currentHousehold, scopeKind, week, progress]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { setReport(null); }, [scopeKind, week]);

  const s = styles(colors);
  const cur = report?.currencies.find((c) => c.currency === currency) ?? null;

  return (
    <View style={[s.container, { paddingTop: insets.top + 48 }]}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Informe semanal</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={[s.content, { paddingBottom: 40 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 4 }}>
          <Text style={[s.overline, { color: colors.textTertiary }]}>TU SEMANA</Text>
          <Text style={[s.weekTitle, { color: colors.textPrimary }]}>{capitalize(formatWeekLabel(week))}</Text>
        </View>

        {currentHousehold && (
          <Segmented
            colors={colors}
            options={[{ id: 'personal', label: 'Personal' }, { id: 'hogar', label: 'Hogar' }]}
            value={scopeKind}
            onChange={(v) => setScopeKind(v as 'personal' | 'hogar')}
          />
        )}

        {error ? (
          <Empty colors={colors} icon="cloud-offline-outline" title="No se pudo cargar el informe" text="Revisá tu conexión y volvé a intentar." action={{ label: 'Reintentar', onPress: load }} />
        ) : !report ? (
          <ScreenLoader />
        ) : !report.hasActivity || !cur ? (
          <Empty colors={colors} icon="calendar-clear-outline" title="Sin movimientos esta semana" text={scopeKind === 'hogar' ? 'El hogar no registró ingresos ni gastos en estos días.' : 'No registraste ingresos ni gastos en estos días.'} />
        ) : (
          <>
            {report.currencies.length > 1 && (
              <Segmented
                colors={colors}
                options={report.currencies.map((c) => ({ id: c.currency, label: c.currency === 'ARS' ? 'Pesos' : c.currency === 'USD' ? 'Dólares' : c.currency }))}
                value={cur.currency}
                onChange={setCurrency}
              />
            )}

            <Hero r={cur} colors={colors} isDark={isDark} />
            <Insights r={cur} colors={colors} />

            {cur.categories.length > 0 && (
              <Section title="Gasto por categoría" colors={colors}>
                <View style={s.donutRow}>
                  <DonutChart data={cur.categories} progress={progress} trackColor={colors.border} size={124} strokeWidth={18} />
                  <View style={{ flex: 1, gap: 9 }}>
                    {cur.categories.slice(0, 6).map((c, i) => (
                      <View key={c.key} style={s.legendRow}>
                        <View style={[s.legendDot, { backgroundColor: c.color || DONUT_COLORS[i % DONUT_COLORS.length] }]} />
                        <Text style={[s.legendLabel, { color: colors.textPrimary }]} numberOfLines={1}>{c.nombre}</Text>
                        <Text style={[s.legendPct, { color: colors.textTertiary }]}>{Math.round(c.pct * 100)}%</Text>
                      </View>
                    ))}
                  </View>
                </View>
                <View style={[s.divider, { backgroundColor: colors.border }]} />
                {cur.categories.map((c) => (
                  <Row key={c.key} colors={colors} icon={resolveCategoryIcon(c.icono)} color={c.color} title={c.nombre} amount={money(c.total, cur.currency)} />
                ))}
              </Section>
            )}

            <Section title="Gasto por día" colors={colors}>
              <DayBars r={cur} colors={colors} />
            </Section>

            {cur.topExpenses.length > 0 && (
              <Section title="Mayores gastos" colors={colors}>
                {cur.topExpenses.map((t) => (
                  <Row
                    key={t.id}
                    colors={colors}
                    icon={resolveCategoryIcon(t.icono)}
                    color={t.color}
                    title={t.descripcion}
                    sub={`${t.categoria} · ${capitalize(weekdayName(t.fecha))} ${parseYMD(t.fecha).getDate()}`}
                    tag={t.cuota ?? undefined}
                    amount={money(t.monto, cur.currency)}
                  />
                ))}
              </Section>
            )}

            {cur.byPaymentMethod.length > 0 && (
              <Section title="Medio de pago" colors={colors}>
                {cur.byPaymentMethod.map((m) => (
                  <Bar key={m.key} colors={colors} label={m.nombre} value={money(m.total, cur.currency)} pct={m.pct} color={m.color} />
                ))}
              </Section>
            )}

            {report.budgets.length > 0 && (
              <Section title={`Presupuestos de ${report.budgetMonth}`} colors={colors}>
                {report.budgets.map((b) => (
                  <Bar
                    key={b.id}
                    colors={colors}
                    label={b.nombre}
                    value={`${money(b.gastado, 'ARS')} de ${money(b.limite, 'ARS')}`}
                    pct={b.pct}
                    color={b.pct >= 1 ? colors.expense : b.pct >= 0.8 ? colors.warning : colors.primary}
                  />
                ))}
              </Section>
            )}

            {report.upcoming.length > 0 && (
              <Section title="Lo que viene esta semana" colors={colors}>
                {report.upcoming.map((u) => (
                  <Row
                    key={u.key}
                    colors={colors}
                    icon="calendar-outline"
                    color={colors.textSecondary}
                    title={u.descripcion}
                    sub={`${capitalize(weekdayName(u.fecha))} ${parseYMD(u.fecha).getDate()} · ${u.detalle}`}
                    amount={`${u.tipo === 'ingreso' ? '+' : ''}${money(u.monto, u.moneda)}`}
                  />
                ))}
              </Section>
            )}
          </>
        )}

        <Pressable
          onPress={() => router.push('/weekly-report/history')}
          style={({ pressed }) => [s.historyBtn, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
        >
          <Ionicons name="time-outline" size={18} color={colors.primary} />
          <Text style={[s.historyLabel, { color: colors.primary }]}>Semanas anteriores</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const money = (n: number, currency: string) => formatCurrency(n, currency as Currency);

function Hero({ r, colors, isDark }: { r: CurrencyReport; colors: Colors; isDark: boolean }) {
  const s = styles(colors);
  const { ingresos, egresos, balance } = r.totals;
  const prev = r.prevTotals.egresos;
  // R7: contra una semana sin gastos se muestra el monto, no un porcentaje.
  const vsPrev = prev > 0
    ? `${egresos <= prev ? '↓' : '↑'} ${Math.abs(Math.round(((egresos - prev) / prev) * 100))}% en gastos vs. la semana anterior`
    : `La semana anterior: ${money(prev, r.currency)} en gastos`;
  const soft = 'rgba(255,255,255,0.72)';
  return (
    <View style={[s.hero, { backgroundColor: colors.brand }]}>
      <Text style={[s.overline, { color: soft }]}>BALANCE DE LA SEMANA</Text>
      <Text style={[Typography.displayMedium, { color: '#fff' }]} adjustsFontSizeToFit numberOfLines={1}>
        {balance < 0 ? '−' : ''}{money(Math.abs(balance), r.currency)}
      </Text>
      <View style={s.heroCols}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[s.heroLabel, { color: soft }]}>Ingresos</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{money(ingresos, r.currency)}</Text>
        </View>
        <View style={[s.heroSep, { backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.22)' }]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[s.heroLabel, { color: soft }]}>Egresos</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{money(egresos, r.currency)}</Text>
        </View>
      </View>
      <Text style={[s.heroFoot, { color: soft }]}>{vsPrev} · {r.totals.count} movimientos</Text>
    </View>
  );
}

function Insights({ r, colors }: { r: CurrencyReport; colors: Colors }) {
  const s = styles(colors);
  const items = weeklyInsights(r);
  if (items.length === 0) return null;
  return (
    <View style={[s.insights, { backgroundColor: colors.insightBg }]}>
      <Text style={[s.overline, { color: colors.textTertiary }]}>EN POCAS PALABRAS</Text>
      {items.map((i) => (
        <View key={i.key} style={s.insightRow}>
          <View style={[s.insightDot, { backgroundColor: colors.primary }]} />
          <Text style={[s.insightText, { color: colors.textPrimary }]}>{i.text}</Text>
        </View>
      ))}
    </View>
  );
}

function DayBars({ r, colors }: { r: CurrencyReport; colors: Colors }) {
  const s = styles(colors);
  const max = Math.max(...r.byDay.map((d) => d.egresos), 1);
  const peak = r.byDay.reduce((b, d) => (d.egresos > b.egresos ? d : b), r.byDay[0]!);
  return (
    <View style={s.days}>
      {r.byDay.map((d, i) => {
        const isPeak = d.egresos > 0 && d.fecha === peak.fecha;
        return (
          <View key={d.fecha} style={s.dayCol} accessible accessibilityLabel={`${weekdayName(d.fecha)}: ${money(d.egresos, r.currency)}`}>
            <View style={s.dayTrack}>
              <View
                style={[
                  s.dayBar,
                  { height: `${Math.max((d.egresos / max) * 100, d.egresos > 0 ? 4 : 0)}%`, backgroundColor: isPeak ? colors.expense : colors.primary, opacity: isPeak ? 1 : 0.55 },
                ]}
              />
            </View>
            <Text style={[s.dayLetter, { color: isPeak ? colors.textPrimary : colors.textTertiary }]}>{DAY_LETTERS[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Section({ title, colors, children }: { title: string; colors: Colors; children: React.ReactNode }) {
  const s = styles(colors);
  return (
    <View style={{ gap: 10 }}>
      <Text style={[s.sectionTitle, { color: colors.textPrimary }]}>{title}</Text>
      <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
    </View>
  );
}

function Row({ colors, icon, color, title, sub, tag, amount }: {
  colors: Colors; icon: React.ComponentProps<typeof Ionicons>['name']; color: string; title: string; sub?: string; tag?: string; amount: string;
}) {
  const s = styles(colors);
  return (
    <View style={s.row}>
      <View style={[s.rowIcon, { backgroundColor: colors.surfaceElevated }]}>
        <Ionicons name={icon} size={17} color={iconContrastColor(color)} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[s.rowTitle, { color: colors.textPrimary, flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
          {tag && (
            <View style={[s.tag, { backgroundColor: colors.surfaceElevated }]}>
              <Text style={[s.tagText, { color: colors.textSecondary }]}>{tag}</Text>
            </View>
          )}
        </View>
        {sub && <Text style={[s.rowSub, { color: colors.textSecondary }]} numberOfLines={1}>{sub}</Text>}
      </View>
      <Text style={[s.rowAmount, { color: colors.textPrimary }]}>{amount}</Text>
    </View>
  );
}

function Bar({ colors, label, value, pct, color }: { colors: Colors; label: string; value: string; pct: number; color: string }) {
  const s = styles(colors);
  return (
    <View style={s.barRow} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={s.barHead}>
        <Text style={[s.rowTitle, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>{label}</Text>
        <Text style={[s.barValue, { color: colors.textSecondary }]}>{value}</Text>
      </View>
      <View style={[s.barTrack, { backgroundColor: colors.surfaceElevated }]}>
        <View style={[s.barFill, { width: `${Math.min(pct, 1) * 100}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function Segmented({ colors, options, value, onChange }: {
  colors: Colors; options: { id: string; label: string }[]; value: string; onChange: (id: string) => void;
}) {
  const s = styles(colors);
  return (
    <View style={[s.segment, { backgroundColor: colors.surfaceElevated }]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[s.segmentItem, active && { backgroundColor: colors.surface }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[s.segmentLabel, { color: active ? colors.textPrimary : colors.textSecondary }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Empty({ colors, icon, title, text, action }: {
  colors: Colors; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string; action?: { label: string; onPress: () => void };
}) {
  const s = styles(colors);
  return (
    <View style={[s.empty, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Ionicons name={icon} size={34} color={colors.textTertiary} />
      <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[s.emptyText, { color: colors.textSecondary }]}>{text}</Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={8}>
          <Text style={[s.historyLabel, { color: colors.primary }]}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = (colors: Colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
    backBtn: { width: 90 },
    content: { paddingHorizontal: 16, paddingTop: 8, gap: 22 },

    overline: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.5 },
    weekTitle: { fontSize: 26, fontFamily: FontFamily.bold, letterSpacing: -0.5, lineHeight: 31 },

    hero: { borderRadius: 20, padding: 20, gap: 10 },
    heroCols: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6 },
    heroSep: { width: 1, alignSelf: 'stretch' },
    heroLabel: { fontSize: 12, fontFamily: FontFamily.medium },
    heroValue: { fontSize: 17, fontFamily: FontFamily.monoBold, color: '#fff' },
    heroFoot: { fontSize: 12.5, fontFamily: FontFamily.regular, marginTop: 4 },

    insights: { borderRadius: 16, padding: 16, gap: 10 },
    insightRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    insightDot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
    insightText: { flex: 1, fontSize: 15, fontFamily: FontFamily.regular, lineHeight: 21 },

    sectionTitle: { fontSize: 17, fontFamily: FontFamily.semiBold, paddingHorizontal: 2 },
    card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
    divider: { height: StyleSheet.hairlineWidth, marginVertical: 6 },

    donutRow: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingVertical: 10 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    legendDot: { width: 9, height: 9, borderRadius: 2 },
    legendLabel: { flex: 1, fontSize: 13, fontFamily: FontFamily.medium },
    legendPct: { fontSize: 12.5, fontFamily: FontFamily.medium },

    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
    rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    rowTitle: { fontSize: 14.5, fontFamily: FontFamily.medium },
    rowSub: { fontSize: 12.5, fontFamily: FontFamily.regular },
    rowAmount: { fontSize: 14, fontFamily: FontFamily.monoBold, letterSpacing: -0.2 },
    tag: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
    tagText: { fontSize: 11, fontFamily: FontFamily.semiBold },

    days: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 140, paddingTop: 10, paddingBottom: 6 },
    dayCol: { flex: 1, alignItems: 'center', gap: 6, height: '100%' },
    dayTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
    dayBar: { width: '100%', borderRadius: 6 },
    dayLetter: { fontSize: 12, fontFamily: FontFamily.semiBold },

    barRow: { gap: 7, paddingVertical: 9 },
    barHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    barValue: { fontSize: 13, fontFamily: FontFamily.mono },
    barTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 4 },

    segment: { flexDirection: 'row', borderRadius: 12, padding: 3 },
    segmentItem: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    segmentLabel: { fontSize: 14, fontFamily: FontFamily.semiBold },

    empty: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingVertical: 36, paddingHorizontal: 24, alignItems: 'center', gap: 8 },
    emptyTitle: { fontSize: 16, fontFamily: FontFamily.semiBold },
    emptyText: { fontSize: 13.5, fontFamily: FontFamily.regular, textAlign: 'center', lineHeight: 19 },

    historyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
    historyLabel: { fontSize: 14.5, fontFamily: FontFamily.semiBold },
  });
