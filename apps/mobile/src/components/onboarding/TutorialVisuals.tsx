import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CreditCardFace } from '@/src/components/ui/CreditCardFace';
import { bankById } from '@/src/constants/banks';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Shadow } from '@/src/theme';

/**
 * Ilustraciones del tutorial de bienvenida, armadas con la misma UI de la app
 * y datos de ejemplo. Reemplazan a las capturas de pantalla: se veían
 * borrosas, mostraban datos de la cuenta de prueba y quedaban viejas apenas
 * cambiaba el diseño.
 */

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function usePalette() {
  const { colors, isDark } = useTheme();
  return {
    colors,
    brand: isDark ? '#1B4A30' : colors.primary,
    accent: isDark ? '#7FCB9C' : colors.primary,
    tile: isDark ? '#20352A' : colors.primaryLight,
  };
}

/** Marco común: una "pantalla" chica con fondo de la app. */
function Frame({ children }: { children: React.ReactNode }) {
  const { colors } = usePalette();
  return <View style={[s.frame, { backgroundColor: colors.background, borderColor: colors.border }]}>{children}</View>;
}

// ── 1. Tus cuentas ───────────────────────────────────────────────────────────
export function AccountsVisual() {
  const { colors, brand, accent, tile } = usePalette();
  const tiles: { icon: IconName; label: string }[] = [
    { icon: 'arrow-up', label: 'Ingreso' },
    { icon: 'arrow-down', label: 'Gasto' },
    { icon: 'swap-horizontal', label: 'Transferir' },
  ];
  return (
    <Frame>
      <View style={[s.brandTop, { backgroundColor: brand }]}>
        <View style={s.tabsRow}>
          <View style={[s.tabActive, { backgroundColor: colors.surface }]}>
            <Text style={[s.tabActiveText, { color: colors.textPrimary }]}>Total</Text>
          </View>
          {['Efectivo', 'Bancos', 'Ahorros'].map((t) => (
            <Text key={t} style={s.tabText}>{t}</Text>
          ))}
        </View>
      </View>
      <View style={[s.accountCard, { backgroundColor: colors.surface }]}>
        <View style={s.amountRow}>
          <Text style={[s.amount, { color: colors.textPrimary }]}>$ 245.300</Text>
          <Ionicons name="eye-outline" size={18} color={accent} />
        </View>
        <Text style={[s.small, { color: colors.textPrimary }]}>
          En octubre entró <Text style={{ color: colors.income, fontFamily: FontFamily.semiBold }}>$ 820.000</Text> y salió{' '}
          <Text style={{ color: colors.expense, fontFamily: FontFamily.semiBold }}>$ 574.700</Text>
        </Text>
        <View style={s.tiles}>
          {tiles.map((t) => (
            <View key={t.label} style={[s.tile, { backgroundColor: tile }]}>
              <Ionicons name={t.icon} size={18} color={accent} />
              <Text style={[s.tileText, { color: accent }]}>{t.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </Frame>
  );
}

// ── 2. Cargar un gasto ───────────────────────────────────────────────────────
export function QuickAddVisual() {
  const { colors, accent } = usePalette();
  const cats: { icon: IconName; label: string; on?: boolean }[] = [
    { icon: 'cart-outline', label: 'Súper', on: true },
    { icon: 'restaurant-outline', label: 'Comida' },
    { icon: 'car-outline', label: 'Transporte' },
  ];
  return (
    <Frame>
      <View style={s.formPad}>
        <Text style={[s.overline, { color: colors.textTertiary }]}>GASTO</Text>
        <Text style={[s.bigAmount, { color: colors.textPrimary }]}>$ 12.500</Text>
        <View style={s.chipsRow}>
          {cats.map((c) => (
            <View
              key={c.label}
              style={[s.chip, { borderColor: c.on ? accent : colors.border, backgroundColor: c.on ? accent : colors.surface }]}
            >
              <Ionicons name={c.icon} size={13} color={c.on ? '#FFFFFF' : colors.textSecondary} />
              <Text style={[s.chipText, { color: c.on ? '#FFFFFF' : colors.textSecondary }]}>{c.label}</Text>
            </View>
          ))}
        </View>
        <Text style={[s.overline, { color: colors.textTertiary, marginTop: 14 }]}>MÉTODO DE PAGO</Text>
        <View style={s.chipsRow}>
          {['Efectivo', 'Débito', 'Visa'].map((m) => (
            <View
              key={m}
              style={[s.chip, { borderColor: m === 'Débito' ? accent : colors.border, backgroundColor: m === 'Débito' ? accent : colors.surface }]}
            >
              <Text style={[s.chipText, { color: m === 'Débito' ? '#FFFFFF' : colors.textSecondary }]}>{m}</Text>
            </View>
          ))}
        </View>
        <View style={[s.saveBtn, { backgroundColor: colors.primary }]}>
          <Text style={s.saveText}>Guardar</Text>
        </View>
      </View>
    </Frame>
  );
}

// ── 3. Tarjetas y cuotas ─────────────────────────────────────────────────────
export function CardsVisual() {
  const { colors, tile, accent } = usePalette();
  const bank = bankById('galicia');
  return (
    <Frame>
      <View style={s.formPad}>
        <CreditCardFace bank={bank} marca="visa" accent={bank?.color ?? colors.primary} nombre="Visa sueldo" style={s.cardFace}>
          <View style={{ gap: 2, marginTop: 10 }}>
            <Text style={s.cardLabel}>A PAGAR · VENCE 10 OCT</Text>
            <Text style={s.cardAmount}>$ 84.000</Text>
          </View>
        </CreditCardFace>
        <View style={[s.row, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <View style={[s.rowIcon, { backgroundColor: tile }]}>
            <Ionicons name="laptop-outline" size={16} color={accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Notebook</Text>
            <Text style={[s.rowDetail, { color: colors.textTertiary }]}>Cuota 3/12</Text>
          </View>
          <Text style={[s.rowAmount, { color: colors.textPrimary }]}>$ 45.000</Text>
        </View>
      </View>
    </Frame>
  );
}

// ── 4. Presupuestos y objetivos ──────────────────────────────────────────────
export function BudgetsVisual() {
  const { colors } = usePalette();
  const bars = [
    { label: 'Súper', value: '$ 180.000 / $ 250.000', pct: 72, color: colors.income },
    { label: 'Salidas', value: '$ 95.000 / $ 100.000', pct: 95, color: colors.warning },
    { label: 'Vacaciones', value: '$ 350.000 de $ 900.000', pct: 39, color: '#2F5D8A' },
  ];
  return (
    <Frame>
      <View style={[s.formPad, { gap: 16 }]}>
        {bars.map((b) => (
          <View key={b.label} style={{ gap: 6 }}>
            <View style={s.barTop}>
              <Text style={[s.rowTitle, { color: colors.textPrimary }]}>{b.label}</Text>
              <Text style={[s.rowDetail, { color: colors.textSecondary }]}>{b.value}</Text>
            </View>
            <View style={[s.track, { backgroundColor: colors.border }]}>
              <View style={[s.fill, { width: `${b.pct}%`, backgroundColor: b.color }]} />
            </View>
          </View>
        ))}
        <View style={[s.alert, { backgroundColor: colors.warningLight }]}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
          <Text style={[s.rowDetail, { color: colors.warning, flex: 1 }]}>Ya usaste el 95% de Salidas este mes</Text>
        </View>
      </View>
    </Frame>
  );
}

// ── 5. Hogar ─────────────────────────────────────────────────────────────────
export function HouseholdVisual() {
  const { colors, brand, tile, accent } = usePalette();
  const people = [
    { name: 'Vos', amount: '$ 210.000', pct: 58 },
    { name: 'Caro', amount: '$ 152.000', pct: 42 },
  ];
  return (
    <Frame>
      <View style={[s.formPad, { gap: 14 }]}>
        <Text style={[s.overline, { color: colors.textTertiary }]}>GASTADO POR CASA EN OCTUBRE</Text>
        <Text style={[s.bigAmount, { color: colors.textPrimary, marginTop: -6 }]}>$ 362.000</Text>
        {people.map((p) => (
          <View key={p.name} style={[s.row, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <View style={[s.avatar, { backgroundColor: brand }]}>
              <Text style={s.avatarText}>{p.name[0]}</Text>
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={[s.rowTitle, { color: colors.textPrimary }]}>{p.name}</Text>
              <View style={[s.track, { backgroundColor: colors.border }]}>
                <View style={[s.fill, { width: `${p.pct}%`, backgroundColor: accent }]} />
              </View>
            </View>
            <Text style={[s.rowAmount, { color: colors.textPrimary }]}>{p.amount}</Text>
          </View>
        ))}
        <View style={[s.alert, { backgroundColor: tile }]}>
          <Ionicons name="people-outline" size={16} color={accent} />
          <Text style={[s.rowDetail, { color: accent, flex: 1 }]}>Supermercado · dividido entre 2</Text>
        </View>
      </View>
    </Frame>
  );
}

const s = StyleSheet.create({
  frame: { width: '100%', borderRadius: 26, borderWidth: 1, overflow: 'hidden', minHeight: 290, ...Shadow.md },

  brandTop: { paddingTop: 22, paddingHorizontal: 14 },
  tabsRow: { flexDirection: 'row', alignItems: 'flex-end' },
  tabActive: { paddingHorizontal: 12, paddingVertical: 9, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  tabActiveText: { fontSize: 13, fontFamily: FontFamily.bold },
  tabText: { fontSize: 13, fontFamily: FontFamily.medium, color: 'rgba(255,255,255,0.8)', paddingHorizontal: 10, paddingVertical: 9 },
  accountCard: { marginHorizontal: 14, marginBottom: 16, borderRadius: 18, borderTopLeftRadius: 0, padding: 14, gap: 10, ...Shadow.md },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { fontSize: 28, fontFamily: FontFamily.bold, letterSpacing: -0.8 },
  small: { fontSize: 12, fontFamily: FontFamily.regular, lineHeight: 17 },
  tiles: { flexDirection: 'row', gap: 6 },
  tile: { flex: 1, borderRadius: 14, paddingVertical: 10, alignItems: 'center', gap: 4 },
  tileText: { fontSize: 11, fontFamily: FontFamily.semiBold },

  formPad: { padding: 18, gap: 8 },
  overline: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1 },
  bigAmount: { fontSize: 34, fontFamily: FontFamily.bold, letterSpacing: -1 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { fontSize: 12, fontFamily: FontFamily.medium },
  saveBtn: { marginTop: 16, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 14, fontFamily: FontFamily.semiBold },

  cardFace: { borderRadius: 16, padding: 16, minHeight: 150, justifyContent: 'space-between' },
  cardLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontFamily: FontFamily.semiBold, letterSpacing: 1 },
  cardAmount: { color: '#FFFFFF', fontSize: 20, fontFamily: FontFamily.bold },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 10, marginTop: 6 },
  rowIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 13.5, fontFamily: FontFamily.semiBold },
  rowDetail: { fontSize: 12, fontFamily: FontFamily.regular },
  rowAmount: { fontSize: 13.5, fontFamily: FontFamily.semiBold },

  barTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 10 },

  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 13, fontFamily: FontFamily.bold },
});
