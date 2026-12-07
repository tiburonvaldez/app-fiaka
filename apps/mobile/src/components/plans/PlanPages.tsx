import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import {
  formatPlanPrice,
  GRATIS_LIMITS,
  PLAN_ORDER,
  PLANS,
  recommendPlan,
  type PlanId,
} from '@fiaka/shared';

import { PF, PW } from './paywallTheme';
import { WhatsAppBlock } from './WhatsAppBlock';

type IconName = ComponentProps<typeof Ionicons>['name'];

export const PAGE_COUNT = 8;
export const PAGE_CASA = 1;
export const PAGE_COMPARAR = 6;
export const PAGE_PRUEBA = 7;
export const pageOfPlan = (plan: PlanId) => 2 + PLAN_ORDER.indexOf(plan);
export const planOfPage = (page: number): PlanId | null => PLAN_ORDER[page - 2] ?? null;

const SEAT_COLORS = ['#A8D5BA', '#F6CF8A', '#E8A33C', '#9CC3E6', '#E3A6B4'];

// ── Piezas ──────────────────────────────────────────────────────────────────

function Chip({ icon }: { icon: IconName }) {
  return (
    <View style={s.chip}>
      <Ionicons name={icon} size={20} color={PW.green} />
    </View>
  );
}

function Feature({ icon, title, desc }: { icon: IconName; title: string; desc: string }) {
  return (
    <View style={s.feature}>
      <Chip icon={icon} />
      <View style={{ flex: 1 }}>
        <Text style={s.featureTitle}>{title}</Text>
        <Text style={s.featureDesc}>{desc}</Text>
      </View>
    </View>
  );
}

function Tile({ icon, title, desc }: { icon: IconName; title: string; desc: string }) {
  return (
    <View style={s.tile}>
      <Chip icon={icon} />
      <Text style={s.tileTitle}>{title}</Text>
      <Text style={s.tileDesc}>{desc}</Text>
    </View>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <View style={s.grid}>{children}</View>;
}

function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

const PREMIUM_TILES: { icon: IconName; title: string; desc: string }[] = [
  { icon: 'bar-chart-outline', title: 'Informes', desc: 'Mes a mes' },
  { icon: 'mail-outline', title: 'Del mail', desc: 'Compras solas' },
  { icon: 'sparkles-outline', title: 'Con IA', desc: 'Preguntale' },
  { icon: 'infinite-outline', title: 'Sin límites', desc: 'Ni publicidad' },
];

// ── 0 · Presentación ────────────────────────────────────────────────────────

export function IntroPage() {
  const tiles: { icon: IconName; title: string; desc: string }[] = [
    { icon: 'bar-chart-outline', title: 'Informes claros', desc: 'Mes a mes' },
    { icon: 'mail-outline', title: 'Gastos del mail', desc: 'Se cargan solos' },
    { icon: 'sparkles-outline', title: 'Búsqueda con IA', desc: 'Preguntale' },
    { icon: 'home-outline', title: 'Toda la casa', desc: 'Pareja y Familia' },
  ];
  return (
    <View style={s.gap16}>
      <View style={s.hero}>
        <Text style={s.heroTitle}>Todo fiaka,</Text>
        <Text style={s.heroSub}>en un solo pago</Text>
        <Text style={s.heroLede}>Cuatro planes, uno para cada casa. Probás todo 14 días gratis y sin tarjeta.</Text>
      </View>
      <WhatsAppBlock />
      <View style={s.grid}>
        {tiles.map((t) => (
          <View key={t.title} style={s.glassTile}>
            <Ionicons name={t.icon} size={20} color={PW.mint} />
            <View style={{ flex: 1 }}>
              <Text style={s.glassTitle}>{t.title}</Text>
              <Text style={s.glassDesc}>{t.desc}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── 1 · ¿Cuántos son en casa? ───────────────────────────────────────────────

export function HouseholdPage({
  personas,
  onChange,
  initials,
  onOpenPlan,
}: {
  personas: number;
  onChange: (n: number) => void;
  initials: string[];
  onOpenPlan: (plan: PlanId) => void;
}) {
  const rec = recommendPlan(personas);
  const each = PLANS[rec].precioMensual / personas;
  return (
    <Card>
      <Text style={s.cardTitle}>¿Cuántos son en casa?</Text>

      <View style={s.stepper}>
        <Pressable
          style={[s.stepBtn, personas <= 1 && s.disabled]}
          disabled={personas <= 1}
          onPress={() => onChange(personas - 1)}
          accessibilityRole="button"
          accessibilityLabel="Una persona menos"
        >
          <Ionicons name="remove" size={22} color={PW.ink} />
        </Pressable>
        <Text style={s.stepValue} accessibilityLiveRegion="polite">{personas}</Text>
        <Pressable
          style={[s.stepBtn, personas >= 5 && s.disabled]}
          disabled={personas >= 5}
          onPress={() => onChange(personas + 1)}
          accessibilityRole="button"
          accessibilityLabel="Una persona más"
        >
          <Ionicons name="add" size={22} color={PW.ink} />
        </Pressable>
      </View>

      <View style={s.seats}>
        {Array.from({ length: 5 }, (_, i) => (
          <View key={i} style={[s.seat, { backgroundColor: i < personas ? SEAT_COLORS[i] : PW.empty }]}>
            {i < personas && <Text style={s.seatText}>{initials[i] ?? String(i + 1)}</Text>}
          </View>
        ))}
      </View>

      <View style={s.recBox}>
        <Text style={s.recTitle}>Te conviene {PLANS[rec].nombre}</Text>
        <Text style={s.recLine}>Sale {formatPlanPrice(each)} por mes cada uno.</Text>
        {personas > 1 && (
          <Text style={s.recLine}>Con {personas} Premium serían {formatPlanPrice(PLANS.premium.precioMensual * personas)}.</Text>
        )}
      </View>

      <Text style={s.sectionLabel}>Todos los planes</Text>
      <Grid>
        {PLAN_ORDER.map((id) => (
          <Pressable
            key={id}
            onPress={() => onOpenPlan(id)}
            style={[s.planTile, id === rec && s.planTileRec]}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${PLANS[id].nombre}`}
          >
            <View style={[s.planSquare, { backgroundColor: PLANS[id].color }]} />
            <Text style={s.planTileName}>{PLANS[id].nombre}</Text>
            <Text style={s.planTilePrice}>{formatPlanPrice(PLANS[id].precioMensual)} por mes</Text>
          </Pressable>
        ))}
      </Grid>
    </Card>
  );
}

// ── 2-5 · Un plan ───────────────────────────────────────────────────────────

const HOGAR_FEATURES = (personas: string): { icon: IconName; title: string; desc: string }[] => [
  { icon: 'people-outline', title: personas, desc: 'Cada uno con su cuenta y su WhatsApp.' },
  { icon: 'sparkles-outline', title: 'Todo Premium', desc: 'WhatsApp, informes, mail, IA y sin límites.' },
  { icon: 'swap-horizontal-outline', title: 'Gastos compartidos', desc: 'Los dos ven lo mismo, al día.' },
  { icon: 'checkmark-done-outline', title: 'Saldar cuentas', desc: 'Quién le debe a quién, y listo.' },
  { icon: 'home-outline', title: 'Topes de la casa', desc: 'Un límite de gasto para todos.' },
];

const PLAN_BODY: Record<PlanId, { icon: IconName; title: string; desc: string }[]> = {
  gratis: [
    { icon: 'create-outline', title: `${GRATIS_LIMITS.movimientos_mes} movimientos por mes`, desc: 'Para anotar lo de todos los días.' },
    { icon: 'repeat-outline', title: `${GRATIS_LIMITS.gastos_fijos} gastos fijos`, desc: 'Alquiler, luz, internet.' },
    { icon: 'speedometer-outline', title: `${GRATIS_LIMITS.topes} tope`, desc: 'Un límite de gasto por mes.' },
    { icon: 'time-outline', title: `${GRATIS_LIMITS.historial_meses} meses de historial`, desc: 'Lo anterior queda guardado, no se borra.' },
    { icon: 'megaphone-outline', title: 'Con publicidad', desc: 'Un aviso chico en Inicio.' },
  ],
  premium: [],
  pareja: HOGAR_FEATURES('Para 2 personas'),
  familia: HOGAR_FEATURES('Hasta 5 personas'),
};

export function PlanPage({ plan }: { plan: PlanId }) {
  const def = PLANS[plan];
  const free = plan === 'gratis';
  return (
    <View style={s.planCard}>
      <View style={[s.planHeader, { backgroundColor: def.color }]}>
        <Text style={s.planName}>{def.nombre}</Text>
        <Text style={s.planPrice}>
          {formatPlanPrice(def.precioMensual)}
          <Text style={s.planPer}>{free ? ' para siempre' : ' por mes'}</Text>
        </Text>
        {!free && <Text style={s.planYear}>o {formatPlanPrice(def.precioAnual)} por año (2 meses gratis)</Text>}
        {free && (
          <View style={s.tag}>
            <Text style={s.tagText}>Con publicidad y límites</Text>
          </View>
        )}
        <Text style={s.planPitch}>{def.pitch}</Text>
      </View>
      <View style={s.planBody}>
        {plan === 'premium' ? (
          <>
            <WhatsAppBlock />
            <Grid>
              {PREMIUM_TILES.map((t) => <Tile key={t.title} {...t} />)}
            </Grid>
          </>
        ) : (
          PLAN_BODY[plan].map((f) => <Feature key={f.title} {...f} />)
        )}
      </View>
    </View>
  );
}

// ── 6 · Compará y elegí ─────────────────────────────────────────────────────

type Cell = string | boolean;
const ROWS: { label: string; values: [Cell, Cell, Cell, Cell] }[] = [
  { label: 'Personas', values: ['1', '1', '2', '5'] },
  { label: 'Movimientos', values: [String(GRATIS_LIMITS.movimientos_mes), 'Sin tope', 'Sin tope', 'Sin tope'] },
  { label: 'Historial', values: [`${GRATIS_LIMITS.historial_meses} meses`, 'Todo', 'Todo', 'Todo'] },
  { label: 'Publicidad', values: ['Sí', 'No', 'No', 'No'] },
  { label: 'WhatsApp', values: [false, true, true, true] },
  { label: 'Informes', values: [false, true, true, true] },
  { label: 'Gastos del mail', values: [false, true, true, true] },
  { label: 'Búsqueda con IA', values: [false, true, true, true] },
  { label: 'Gastos compartidos', values: [false, false, true, true] },
];

export function ComparePage({ selected, onSelect }: { selected: PlanId; onSelect: (p: PlanId) => void }) {
  const colStyle = (i: number) => [s.col, PLAN_ORDER[i] === selected && s.colSelected];
  return (
    <Card>
      <Text style={s.cardTitle}>Compará y elegí</Text>
      <View style={s.table}>
        <View style={s.row}>
          <View style={s.labelCol} />
          {PLAN_ORDER.map((id, i) => {
            const on = id === selected;
            return (
              <Pressable
                key={id}
                onPress={() => onSelect(id)}
                style={[...colStyle(i), s.headCell, on && s.headSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`Elegir ${PLANS[id].nombre}`}
              >
                <Text style={[s.headName, on && s.onGreen]} numberOfLines={1} adjustsFontSizeToFit>{PLANS[id].nombre}</Text>
                <Text style={[s.headPrice, on && s.onGreen]} numberOfLines={1} adjustsFontSizeToFit>{formatPlanPrice(PLANS[id].precioMensual)}</Text>
              </Pressable>
            );
          })}
        </View>
        {ROWS.map((r) => (
          <View key={r.label} style={[s.row, s.rowLine]}>
            <Text style={s.labelCol}>{r.label}</Text>
            {r.values.map((v, i) => (
              <Pressable key={i} onPress={() => onSelect(PLAN_ORDER[i]!)} style={[...colStyle(i), s.cell]}>
                {typeof v === 'boolean' ? (
                  v
                    ? <Ionicons name="checkmark" size={18} color={PW.green} accessibilityLabel="Sí" />
                    : <Text style={s.dash} accessibilityLabel="No">–</Text>
                ) : (
                  <Text style={s.cellText}>{v}</Text>
                )}
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      <Text style={s.footnote}>Precios por mes, finales en pesos, con IVA.</Text>
    </Card>
  );
}

// ── 7 · Cómo funciona tu prueba ─────────────────────────────────────────────

export function TrialPage() {
  const steps = [
    { when: 'Hoy', title: 'Tenés todo, sin tarjeta', desc: 'Usás el plan completo durante 14 días.' },
    { when: '12', title: 'Te avisamos', desc: 'Dos días antes, para que elijas con tiempo.' },
    { when: '14', title: 'Elegís vos', desc: 'Seguís con un plan o volvés a Gratis. No se borra nada y nunca cobramos sin que digas que sí.' },
  ];
  return (
    <Card>
      <Text style={s.cardTitle}>Cómo funciona tu prueba</Text>
      <View style={{ gap: 0 }}>
        {steps.map((st, i) => (
          <View key={st.when} style={s.step}>
            <View style={s.rail}>
              <View style={[s.dot, i === 0 && s.dotOn]}>
                <Text style={[s.dotText, i === 0 && s.onGreen]}>{st.when}</Text>
              </View>
              {i < steps.length - 1 && <View style={s.line} />}
            </View>
            <View style={s.stepBody}>
              <Text style={s.featureTitle}>{st.title}</Text>
              <Text style={s.featureDesc}>{st.desc}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={s.footnote}>Precios finales en pesos, con IVA. Cancelás cuando quieras.</Text>
    </Card>
  );
}

const s = StyleSheet.create({
  gap16: { gap: 16 },
  onGreen: { color: PW.white },
  disabled: { opacity: 0.35 },

  hero: { alignItems: 'center', paddingTop: 8, paddingBottom: 4 },
  heroTitle: { fontFamily: PF.bold, fontSize: 60, lineHeight: 64, letterSpacing: -1.2, color: PW.white, textAlign: 'center' },
  heroSub: { fontFamily: PF.semiBold, fontSize: 40, lineHeight: 46, letterSpacing: -0.8, color: PW.mint, textAlign: 'center' },
  heroLede: { fontFamily: PF.medium, fontSize: 17, lineHeight: 24, color: PW.white70, textAlign: 'center', marginTop: 12, maxWidth: 320 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  glassTile: {
    width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: PW.tile, borderWidth: 1, borderColor: PW.tileBorder, borderRadius: 14, padding: 12,
  },
  glassTitle: { fontFamily: PF.semiBold, fontSize: 14, color: PW.white },
  glassDesc: { fontFamily: PF.medium, fontSize: 12, color: PW.white70 },

  card: { backgroundColor: PW.cream, borderRadius: 20, padding: 18, gap: 14 },
  cardTitle: { fontFamily: PF.bold, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: PW.ink },
  sectionLabel: { fontFamily: PF.semiBold, fontSize: 16, color: PW.ink, marginTop: 4 },
  footnote: { fontFamily: PF.medium, fontSize: 13, lineHeight: 18, color: PW.ink3 },

  chip: { width: 40, height: 40, borderRadius: 12, backgroundColor: PW.chip, alignItems: 'center', justifyContent: 'center' },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: PW.white, borderRadius: 14, padding: 12 },
  featureTitle: { fontFamily: PF.semiBold, fontSize: 16, color: PW.ink },
  featureDesc: { fontFamily: PF.medium, fontSize: 14, lineHeight: 19, color: PW.ink2, marginTop: 1 },
  tile: { width: '48%', flexGrow: 1, backgroundColor: PW.white, borderRadius: 14, padding: 12, gap: 6 },
  tileTitle: { fontFamily: PF.semiBold, fontSize: 16, color: PW.ink, marginTop: 2 },
  tileDesc: { fontFamily: PF.medium, fontSize: 13, color: PW.ink2 },

  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  stepBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: PW.white, borderWidth: 1, borderColor: PW.divider, alignItems: 'center', justifyContent: 'center' },
  stepValue: { fontFamily: PF.bold, fontSize: 44, color: PW.ink, minWidth: 40, textAlign: 'center', fontVariant: ['tabular-nums'] },
  seats: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  seat: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  seatText: { fontFamily: PF.bold, fontSize: 15, color: PW.ink },
  recBox: { backgroundColor: PW.green, borderRadius: 16, padding: 16, gap: 4 },
  recTitle: { fontFamily: PF.bold, fontSize: 22, color: PW.white, marginBottom: 2 },
  recLine: { fontFamily: PF.medium, fontSize: 15, color: PW.white70 },
  planTile: { width: '48%', flexGrow: 1, backgroundColor: PW.white, borderRadius: 14, padding: 12, gap: 4 },
  planTileRec: { borderWidth: 1.5, borderColor: PW.green, padding: 10.5 },
  planSquare: { width: 18, height: 18, borderRadius: 5, marginBottom: 4 },
  planTileName: { fontFamily: PF.semiBold, fontSize: 16, color: PW.ink },
  planTilePrice: { fontFamily: PF.medium, fontSize: 13, color: PW.ink2 },

  planCard: { backgroundColor: PW.cream, borderRadius: 20, overflow: 'hidden' },
  planHeader: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 18, gap: 4 },
  planName: { fontFamily: PF.bold, fontSize: 34, lineHeight: 38, letterSpacing: -0.6, color: PW.ink },
  planPrice: { fontFamily: PF.bold, fontSize: 40, lineHeight: 46, letterSpacing: -0.8, color: PW.ink, fontVariant: ['tabular-nums'] },
  planPer: { fontFamily: PF.medium, fontSize: 18, letterSpacing: 0, color: PW.ink2 },
  planYear: { fontFamily: PF.medium, fontSize: 13, color: PW.ink2 },
  tag: { backgroundColor: PW.ink, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, marginTop: 6 },
  tagText: { fontFamily: PF.semiBold, fontSize: 13, color: PW.white },
  planPitch: { fontFamily: PF.medium, fontSize: 15, lineHeight: 21, color: PW.ink, textAlign: 'center', marginTop: 6 },
  planBody: { padding: 14, gap: 10 },

  table: { borderRadius: 14, backgroundColor: PW.white, paddingVertical: 4, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  rowLine: { borderTopWidth: 1, borderTopColor: PW.divider },
  labelCol: { width: 86, paddingVertical: 10, paddingLeft: 6, paddingRight: 4, fontFamily: PF.medium, fontSize: 13, lineHeight: 17, color: PW.ink2, alignSelf: 'center' },
  col: { flex: 1, marginHorizontal: 2, alignItems: 'center', justifyContent: 'center' },
  colSelected: { backgroundColor: PW.tint },
  headCell: { paddingVertical: 8, paddingHorizontal: 2, borderTopLeftRadius: 10, borderTopRightRadius: 10, gap: 1 },
  headSelected: { backgroundColor: PW.green },
  headName: { fontFamily: PF.semiBold, fontSize: 13, color: PW.ink },
  headPrice: { fontFamily: PF.medium, fontSize: 12, color: PW.ink2, fontVariant: ['tabular-nums'] },
  cell: { paddingVertical: 8, paddingHorizontal: 2 },
  cellText: { fontFamily: PF.semiBold, fontSize: 12, lineHeight: 15, color: PW.ink, textAlign: 'center' },
  dash: { fontFamily: PF.medium, fontSize: 16, color: PW.ink3 },

  step: { flexDirection: 'row', gap: 14 },
  rail: { alignItems: 'center', width: 48 },
  dot: { width: 48, height: 48, borderRadius: 14, backgroundColor: PW.white, borderWidth: 1, borderColor: PW.divider, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: PW.green, borderColor: PW.green },
  dotText: { fontFamily: PF.bold, fontSize: 15, color: PW.ink },
  line: { width: 2, flex: 1, minHeight: 18, backgroundColor: PW.divider, marginVertical: 4 },
  stepBody: { flex: 1, paddingTop: 4, paddingBottom: 18 },
});
