import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Dimensions,
} from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Props = { onNext: () => void; onBack: () => void };

// ─── Helpers ─────────────────────────────────────────────────────────────────

function Callout({ text, color, arrow = 'up' }: { text: string; color: string; arrow?: 'up' | 'down' }) {
  return (
    <View style={[call.wrap, { borderColor: color + '60', backgroundColor: color + '15' }]}>
      {arrow === 'down' && <Text style={[call.arrow, { color }]}>▲</Text>}
      <Text style={[call.text, { color }]}>{text}</Text>
      {arrow === 'up' && <Text style={[call.arrow, { color }]}>▼</Text>}
    </View>
  );
}

const call = StyleSheet.create({
  wrap: { borderWidth: 1, borderRadius: BorderRadius.md, paddingHorizontal: Spacing[3], paddingVertical: Spacing[1], alignSelf: 'center', alignItems: 'center' },
  text: { ...Typography.caption, fontWeight: '700' },
  arrow: { fontSize: 10 },
});

// ─── Mocks visuales ──────────────────────────────────────────────────────────

function MockAgregarTransaccion({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View style={[mock.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {/* Pasos numerados */}
      <View style={mock.stepsRow}>
        {[
          { n: '1', label: 'Monto', active: true },
          { n: '2', label: 'Categoría', active: false },
          { n: '3', label: 'Guardar', active: false },
        ].map((s) => (
          <View key={s.n} style={mock.stepItem}>
            <View style={[mock.stepCircle, { backgroundColor: s.active ? colors.primary : colors.border }]}>
              <Text style={{ color: s.active ? '#fff' : colors.textTertiary, fontSize: 11, fontWeight: '700' }}>{s.n}</Text>
            </View>
            <Text style={[Typography.caption, { color: s.active ? colors.primary : colors.textTertiary }]}>{s.label}</Text>
          </View>
        ))}
      </View>

      {/* Monto */}
      <View style={[mock.amountBox, { backgroundColor: colors.primaryLight, borderColor: colors.primary, borderWidth: 1.5 }]}>
        <Text style={[Typography.caption, { color: colors.textTertiary }]}>MONTO</Text>
        <Text style={[Typography.headingLarge, { color: colors.primary }]}>$ 1.500,00</Text>
        <Text style={[Typography.caption, { color: colors.textTertiary }]}>💳  Débito  ·  📅  Hoy</Text>
      </View>

      {/* Categorías */}
      <View style={mock.chipRow}>
        {[
          { icon: '🍔', label: 'Comida', sel: true },
          { icon: '🚌', label: 'Transp.', sel: false },
          { icon: '🎬', label: 'Ocio', sel: false },
        ].map((c) => (
          <View key={c.icon} style={[mock.chip, {
            backgroundColor: c.sel ? colors.primary : colors.background,
            borderColor: c.sel ? colors.primary : colors.border,
          }]}>
            <Text style={{ fontSize: 14 }}>{c.icon}</Text>
            <Text style={[Typography.caption, { color: c.sel ? '#fff' : colors.textSecondary }]}>{c.label}</Text>
          </View>
        ))}
      </View>

      {/* Tab bar */}
      <View style={[mock.tabBar, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        {['🏠', '📊', null, '📋', '👤'].map((icon, i) => icon
          ? <Text key={i} style={mock.tabIcon}>{icon}</Text>
          : (
            <View key={i} style={[mock.plusBtn, { backgroundColor: colors.primary }]}>
              <Text style={mock.plusText}>+</Text>
            </View>
          )
        )}
      </View>
      <Callout text="Tocá + para agregar" color={colors.primary} arrow="down" />
    </View>
  );
}

function MockCategorias({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  const cats = [
    { icon: '🍔', label: 'Comida',     color: '#F97316' },
    { icon: '🚌', label: 'Transporte', color: '#3B82F6' },
    { icon: '🏥', label: 'Salud',      color: '#10B981' },
    { icon: '🎬', label: 'Ocio',       color: '#8B5CF6' },
    { icon: '🏠', label: 'Hogar',      color: '#EC4899' },
    { icon: '📚', label: 'Educación',  color: '#F59E0B' },
  ];
  return (
    <View style={[mock.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[3] }]}>
        ELEGÍ UNA CATEGORÍA
      </Text>
      <View style={mock.chipGrid}>
        {cats.map((c) => (
          <View key={c.icon} style={[mock.bigChip, { backgroundColor: c.color + '18', borderColor: c.color + '50' }]}>
            <Text style={{ fontSize: 20 }}>{c.icon}</Text>
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>{c.label}</Text>
          </View>
        ))}
      </View>
      {/* Nueva categoría */}
      <View style={[mock.newCatRow, { borderColor: colors.primary + '60', backgroundColor: colors.primaryLight }]}>
        <Text style={{ fontSize: 16 }}>✏️</Text>
        <Text style={[Typography.bodySmall, { color: colors.primary, flex: 1 }]}>Crear categoría personalizada</Text>
        <Text style={{ color: colors.primary }}>›</Text>
      </View>
      <Callout text="Las categorías son 100% tuyas" color={colors.primary} arrow="up" />
    </View>
  );
}

function MockDashboard({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View style={[mock.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>MAYO 2026  ·  BALANCE</Text>
      <Text style={[Typography.headingLarge, { color: colors.income, marginVertical: Spacing[1] }]}>+$24.500</Text>

      {/* Resumen */}
      <View style={mock.summaryRow}>
        <View style={[mock.summaryCard, { backgroundColor: colors.income + '15', borderColor: colors.income + '40' }]}>
          <Text style={[Typography.caption, { color: colors.income }]}>INGRESOS</Text>
          <Text style={[Typography.headingSmall, { color: colors.income }]}>+$80.000</Text>
        </View>
        <View style={[mock.summaryCard, { backgroundColor: colors.expense + '15', borderColor: colors.expense + '40' }]}>
          <Text style={[Typography.caption, { color: colors.expense }]}>GASTOS</Text>
          <Text style={[Typography.headingSmall, { color: colors.expense }]}>-$55.500</Text>
        </View>
      </View>

      <View style={[mock.divider, { backgroundColor: colors.border }]} />

      {[
        { icon: '💰', label: 'Sueldo',        monto: '+$80.000', color: colors.income },
        { icon: '🍔', label: 'Supermercado',  monto: '-$12.300', color: colors.expense },
        { icon: '🚌', label: 'Transporte',    monto: '-$3.200',  color: colors.expense },
        { icon: '🎬', label: 'Netflix',       monto: '-$3.600',  color: colors.expense },
      ].map((t, i) => (
        <View key={i} style={mock.txRow}>
          <View style={[mock.txIcon, { backgroundColor: i === 0 ? colors.income + '20' : colors.expense + '15' }]}>
            <Text style={{ fontSize: 13 }}>{t.icon}</Text>
          </View>
          <Text style={[Typography.bodySmall, { flex: 1, color: colors.textPrimary }]}>{t.label}</Text>
          <Text style={[Typography.label, { color: t.color, fontWeight: '700' }]}>{t.monto}</Text>
        </View>
      ))}
      <Callout text="Todo en un solo lugar" color={colors.primary} arrow="up" />
    </View>
  );
}

function MockGraficos({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  const bars = [
    { label: 'Ene', h: 38, v: '$38k' },
    { label: 'Feb', h: 62, v: '$62k' },
    { label: 'Mar', h: 48, v: '$48k' },
    { label: 'Abr', h: 85, v: '$85k', highlight: true },
    { label: 'May', h: 55, v: '$55k' },
  ];
  const cats = [
    { icon: '🍔', label: 'Comida',     pct: 42, color: '#F97316' },
    { icon: '🚌', label: 'Transporte', pct: 22, color: '#3B82F6' },
    { icon: '🎬', label: 'Ocio',       pct: 19, color: '#8B5CF6' },
    { icon: '🏥', label: 'Salud',      pct: 17, color: '#10B981' },
  ];
  return (
    <View style={[mock.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>GASTOS POR MES</Text>
      <View style={mock.barChart}>
        {bars.map((b, i) => (
          <View key={i} style={mock.barWrapper}>
            <Text style={[Typography.caption, { color: b.highlight ? colors.expense : colors.textTertiary, fontSize: 9 }]}>{b.v}</Text>
            <View style={[mock.bar, {
              height: b.h,
              backgroundColor: b.highlight ? colors.expense : colors.primary,
              opacity: b.highlight ? 1 : 0.75,
            }]} />
            <Text style={[Typography.caption, { color: b.highlight ? colors.expense : colors.textTertiary }]}>{b.label}</Text>
          </View>
        ))}
      </View>
      {bars[3] && <Callout text="Mes con más gastos" color={colors.expense} arrow="down" />}

      <View style={[mock.divider, { backgroundColor: colors.border, marginVertical: Spacing[3] }]} />

      <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>POR CATEGORÍA</Text>
      {cats.map((c) => (
        <View key={c.icon} style={mock.catBarRow}>
          <Text style={{ fontSize: 13, width: 20 }}>{c.icon}</Text>
          <Text style={[Typography.caption, { color: colors.textPrimary, width: 68 }]}>{c.label}</Text>
          <View style={[mock.catTrack, { backgroundColor: colors.border, flex: 1 }]}>
            <View style={[mock.catFill, { width: `${c.pct}%` as any, backgroundColor: c.color }]} />
          </View>
          <Text style={[Typography.caption, { color: colors.textTertiary, width: 28, textAlign: 'right' }]}>{c.pct}%</Text>
        </View>
      ))}
    </View>
  );
}

function MockPresupuesto({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  const budgets = [
    { label: '🍔 Comida',     spent: 8500,  limit: 10000, pct: 85 },
    { label: '🚌 Transporte', spent: 1200,  limit: 3000,  pct: 40 },
    { label: '🎬 Ocio',       spent: 3200,  limit: 3000,  pct: 107 },
    { label: '🏥 Salud',      spent: 1800,  limit: 5000,  pct: 36 },
  ];
  return (
    <View style={[mock.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[3] }]}>PRESUPUESTO — MAYO</Text>
      {budgets.map((b, i) => {
        const color = b.pct > 100 ? colors.expense : b.pct > 80 ? colors.warning : colors.success;
        const statusIcon = b.pct > 100 ? '🔴' : b.pct > 80 ? '🟡' : '🟢';
        return (
          <View key={i} style={{ marginBottom: Spacing[3] }}>
            <View style={mock.budgetRow}>
              <Text style={[Typography.bodySmall, { color: colors.textPrimary, flex: 1 }]}>{b.label}</Text>
              <Text style={{ fontSize: 12 }}>{statusIcon}</Text>
              <Text style={[Typography.caption, { color, marginLeft: 4, fontWeight: '700' }]}>
                {b.pct > 100 ? '¡Superado!' : `${b.pct}%`}
              </Text>
            </View>
            <View style={[mock.progressTrack, { backgroundColor: colors.border }]}>
              <View style={[mock.progressFill, {
                width: `${Math.min(b.pct, 100)}%` as any,
                backgroundColor: color,
              }]} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={[Typography.caption, { color: colors.textTertiary }]}>${b.spent.toLocaleString('es-AR')}</Text>
              <Text style={[Typography.caption, { color: colors.textTertiary }]}>límite ${b.limit.toLocaleString('es-AR')}</Text>
            </View>
          </View>
        );
      })}
      <Callout text="Te avisamos al 80% y al 100%" color={colors.warning} arrow="up" />
    </View>
  );
}

function MockHogar({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  const members = [
    { avatar: '😊', name: 'Santiago', role: 'Admin', color: colors.primary },
    { avatar: '👩', name: 'María',    role: 'Miembro', color: colors.success },
    { avatar: '👴', name: 'José',     role: 'Miembro', color: '#8B5CF6' },
  ];
  const shared = [
    { icon: '🛒', who: 'María',    what: 'Super', monto: '-$8.200' },
    { icon: '💡', who: 'José',     what: 'Luz',   monto: '-$4.500' },
    { icon: '🍕', who: 'Santiago', what: 'Pizza', monto: '-$3.100' },
  ];
  return (
    <View style={[mock.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>HOGAR — FAMILIA GARCÍA</Text>

      {/* Miembros */}
      <View style={mock.memberRow}>
        {members.map((m) => (
          <View key={m.name} style={mock.memberItem}>
            <View style={[mock.avatar, { backgroundColor: m.color + '25', borderColor: m.color }]}>
              <Text style={{ fontSize: 18 }}>{m.avatar}</Text>
            </View>
            <Text style={[Typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>{m.name}</Text>
            <View style={[mock.roleBadge, { backgroundColor: m.role === 'Admin' ? colors.primary + '25' : colors.border }]}>
              <Text style={[{ fontSize: 9, color: m.role === 'Admin' ? colors.primary : colors.textTertiary, fontWeight: '700' }]}>{m.role}</Text>
            </View>
          </View>
        ))}
        <View style={mock.memberItem}>
          <View style={[mock.avatar, { backgroundColor: colors.border, borderColor: colors.border, borderStyle: 'dashed' }]}>
            <Text style={{ color: colors.textTertiary, fontSize: 18, fontWeight: '700' }}>+</Text>
          </View>
          <Text style={[Typography.caption, { color: colors.textTertiary }]}>Invitar</Text>
        </View>
      </View>

      {/* Gastos compartidos */}
      <View style={[mock.divider, { backgroundColor: colors.border, marginBottom: Spacing[2] }]} />
      <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>ÚLTIMOS COMPARTIDOS</Text>
      {shared.map((s, i) => (
        <View key={i} style={mock.sharedRow}>
          <Text style={{ fontSize: 14 }}>{s.icon}</Text>
          <Text style={[Typography.caption, { color: colors.textSecondary, width: 52 }]}>{s.who}</Text>
          <Text style={[Typography.bodySmall, { flex: 1, color: colors.textPrimary }]}>{s.what}</Text>
          <Text style={[Typography.label, { color: colors.expense, fontWeight: '700' }]}>{s.monto}</Text>
        </View>
      ))}

      {/* Código */}
      <View style={[mock.codeBox, { backgroundColor: colors.primaryLight, marginTop: Spacing[3] }]}>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>Código de invitación</Text>
        <Text style={[Typography.headingMedium, { color: colors.primary, letterSpacing: 6 }]}>482931</Text>
      </View>
    </View>
  );
}

// ─── Pasos ────────────────────────────────────────────────────────────────────

const TUTORIAL_STEPS = [
  {
    title: 'Registrá cualquier movimiento',
    description: 'Tocá + en la barra inferior. Ingresá el monto, elegí categoría y método de pago en segundos.',
    Mock: MockAgregarTransaccion,
  },
  {
    title: 'Organizá por categorías',
    description: 'Cada gasto tiene su categoría. Podés usar las predefinidas o crear las tuyas con ícono y color.',
    Mock: MockCategorias,
  },
  {
    title: 'Tu dinero de un vistazo',
    description: 'El inicio muestra tu balance del mes, ingresos, gastos y los últimos movimientos en tiempo real.',
    Mock: MockDashboard,
  },
  {
    title: 'Analizá tus finanzas',
    description: 'Gráficos de barras por mes y distribución por categoría para identificar exactamente en qué gastás más.',
    Mock: MockGraficos,
  },
  {
    title: 'Controlá tus límites',
    description: 'Creá presupuestos por categoría. Te alertamos con 🟡 al 80% y 🔴 cuando lo superás.',
    Mock: MockPresupuesto,
  },
  {
    title: 'Finanzas en familia',
    description: 'Creá un hogar, invitá a tu familia con un código y vean todos los gastos compartidos al instante.',
    Mock: MockHogar,
  },
];

// ─── Componente principal ─────────────────────────────────────────────────────

export default function OnboardingStepTutorial({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);

  const s = styles(colors);

  if (!started) {
    return (
      <View style={s.container}>
        <Text style={s.emoji}>🎓</Text>
        <Text style={s.title}>Tutorial rápido</Text>
        <Text style={s.subtitle}>
          6 pasos con capturas reales de la app. Menos de 2 minutos.
        </Text>

        <Pressable
          style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
          onPress={() => setStarted(true)}
        >
          <Text style={s.btnPrimaryText}>🚀  Empezar tutorial</Text>
        </Pressable>

        <Pressable style={s.skipBtn} onPress={onNext}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
            Omitir por ahora
          </Text>
        </Pressable>

        <Pressable style={s.backBtn} onPress={onBack}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  const current = TUTORIAL_STEPS[step];
  const { Mock } = current;
  const isLast = step === TUTORIAL_STEPS.length - 1;

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Progreso */}
      <View style={s.progressRow}>
        {TUTORIAL_STEPS.map((_, i) => (
          <View
            key={i}
            style={[
              s.progressDot,
              { backgroundColor: i <= step ? colors.primary : colors.border },
              i === step && { transform: [{ scale: 1.4 }] },
            ]}
          />
        ))}
        <Text style={[Typography.caption, { color: colors.textTertiary, marginLeft: Spacing[3] }]}>
          {step + 1}/{TUTORIAL_STEPS.length}
        </Text>
      </View>

      {/* Mock visual */}
      <Mock colors={colors} />

      {/* Texto */}
      <Text style={s.stepTitle}>{current.title}</Text>
      <Text style={s.stepDesc}>{current.description}</Text>

      {/* Botón principal */}
      <Pressable
        style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
        onPress={() => isLast ? onNext() : setStep(s => s + 1)}
      >
        <Text style={s.btnPrimaryText}>
          {isLast ? '¡Entendido! Continuar' : 'Siguiente →'}
        </Text>
      </Pressable>

      {step > 0 && (
        <Pressable style={s.backBtn} onPress={() => setStep(s => s - 1)}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>← Anterior</Text>
        </Pressable>
      )}

      <Pressable style={s.skipBtn} onPress={onNext}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Saltar tutorial</Text>
      </Pressable>
    </ScrollView>
  );
}

// ─── Estilos mock ─────────────────────────────────────────────────────────────

const mock = StyleSheet.create({
  card: {
    width: '100%',
    borderWidth: 1,
    borderRadius: BorderRadius.xl,
    padding: Spacing[4],
    marginBottom: Spacing[4],
    ...Shadow.sm,
  },
  // Agregar transacción
  stepsRow: { flexDirection: 'row', justifyContent: 'center', gap: Spacing[5], marginBottom: Spacing[3] },
  stepItem: { alignItems: 'center', gap: 4 },
  stepCircle: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  amountBox: { borderRadius: BorderRadius.md, padding: Spacing[3], alignItems: 'center', marginBottom: Spacing[3] },
  chipRow: { flexDirection: 'row', gap: Spacing[2], marginBottom: Spacing[3] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing[3], paddingVertical: Spacing[1], borderRadius: BorderRadius.full, borderWidth: 1 },
  tabBar: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', borderTopWidth: 1, paddingVertical: Spacing[2], marginBottom: Spacing[2] },
  tabIcon: { fontSize: 18 },
  plusBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  plusText: { color: '#fff', fontSize: 20, fontWeight: '700', lineHeight: 24 },
  // Categorías
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2], marginBottom: Spacing[2] },
  bigChip: { flexDirection: 'column', alignItems: 'center', width: '30%', paddingVertical: Spacing[2], borderRadius: BorderRadius.md, borderWidth: 1, gap: 3 },
  newCatRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], padding: Spacing[3], borderRadius: BorderRadius.md, borderWidth: 1, marginBottom: Spacing[2] },
  // Dashboard
  summaryRow: { flexDirection: 'row', gap: Spacing[2], marginBottom: Spacing[2] },
  summaryCard: { flex: 1, borderWidth: 1, borderRadius: BorderRadius.md, padding: Spacing[2], alignItems: 'center' },
  divider: { height: 1, marginVertical: Spacing[2] },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], paddingVertical: 5 },
  txIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  // Gráficos
  barChart: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing[2], height: 100, marginBottom: Spacing[2] },
  barWrapper: { flex: 1, alignItems: 'center', gap: 3 },
  bar: { width: '100%', borderRadius: 4 },
  catBarRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], marginBottom: Spacing[2] },
  catTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  catFill: { height: '100%', borderRadius: 3 },
  // Presupuesto
  budgetRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  progressTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  // Hogar
  memberRow: { flexDirection: 'row', gap: Spacing[3], marginBottom: Spacing[2] },
  memberItem: { alignItems: 'center', gap: 3 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  roleBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8 },
  sharedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], paddingVertical: 4 },
  codeBox: { borderRadius: BorderRadius.md, padding: Spacing[3], alignItems: 'center' },
});

// ─── Estilos pantalla ─────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6], alignItems: 'center', justifyContent: 'center' },
    scroll: { flex: 1 },
    scrollContent: { padding: Spacing[6], paddingBottom: Spacing[10] },
    emoji: { fontSize: 56, marginBottom: Spacing[4] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[8] },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: Spacing[4],
    },
    progressDot: { width: 8, height: 8, borderRadius: 4 },
    stepTitle: { ...Typography.headingMedium, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    stepDesc: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6], lineHeight: 22 },
    btnPrimary: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      alignItems: 'center',
      marginBottom: Spacing[3],
    },
    btnPrimaryText: { ...Typography.headingSmall, color: '#FFFFFF' },
    skipBtn: { alignItems: 'center', padding: Spacing[3] },
    backBtn: { alignItems: 'center', padding: Spacing[2] },
  });
