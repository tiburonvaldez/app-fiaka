import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily } from '@/src/theme';

/**
 * Piezas de las secciones de Inicio debajo de la tarjeta de cuentas, con el
 * mismo lenguaje visual que Mercado Pago: título grande + link con flecha,
 * carrusel de tarjetas con borde, y filas de actividad con ícono redondo.
 */

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function SectionTitle({ title, linkLabel, onLink }: { title: string; linkLabel?: string; onLink?: () => void }) {
  const { colors, isDark } = useTheme();
  const accent = isDark ? '#7FCB9C' : colors.primary;
  return (
    <View style={s.sectionTitle}>
      <Text style={[s.title, { color: colors.textPrimary }]}>{title}</Text>
      {linkLabel && onLink ? (
        <Pressable onPress={onLink} hitSlop={8} style={s.link}>
          <Text style={[s.linkLabel, { color: accent }]}>{linkLabel}</Text>
          <Ionicons name="arrow-forward" size={17} color={accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

export const RAIL_CARD_WIDTH = 250;

export function RailCard({
  title,
  amount,
  detail,
  buttonLabel,
  onPress,
  accentColor,
  progress,
  negative,
}: {
  title: string;
  amount: string;
  detail: string;
  buttonLabel?: string;
  onPress?: () => void;
  /** Punto de color junto al título (color del banco o del objetivo). */
  accentColor?: string;
  /** 0–100: barra debajo (límite usado de una tarjeta, avance de un objetivo). */
  progress?: number;
  negative?: boolean;
}) {
  const { colors } = useTheme();
  const haptics = useHaptics();
  return (
    <Pressable
      onPress={onPress ? () => { haptics.light(); onPress(); } : undefined}
      style={({ pressed }) => [
        s.railCard,
        { borderColor: colors.border, backgroundColor: colors.surface },
        pressed && onPress && { opacity: 0.85 },
      ]}
    >
      <View style={s.railBody}>
        <View style={s.railTitleRow}>
          {accentColor ? <View style={[s.dot, { backgroundColor: accentColor }]} /> : null}
          <Text style={[s.railTitle, { color: colors.textPrimary }]} numberOfLines={1}>{title}</Text>
        </View>
        <Text style={[s.railAmount, { color: negative ? colors.expense : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
        <Text style={[s.railDetail, { color: colors.textSecondary }]} numberOfLines={2}>{detail}</Text>
      </View>
      {buttonLabel ? (
        <View style={[s.railBtn, { backgroundColor: colors.primary }]}>
          <Text style={s.railBtnLabel}>{buttonLabel}</Text>
        </View>
      ) : null}
      {progress !== undefined ? (
        <View style={[s.meter, { backgroundColor: colors.border }]}>
          <View style={[s.meterFill, { width: `${Math.max(0, Math.min(100, progress))}%`, backgroundColor: accentColor ?? colors.primary }]} />
        </View>
      ) : null}
    </Pressable>
  );
}

export type AccountRowItem = {
  key: string;
  /** Inicial o ícono dentro del círculo de color. */
  initial?: string;
  icon?: IconName;
  color?: string;
  title: string;
  detail: string;
  amount: string;
  /** Texto chico debajo del monto (ej. "Ajustar"), tocable aparte de la fila. */
  actionLabel?: string;
  onAction?: () => void;
  onPress?: () => void;
  /** 0–100: barra debajo (avance de un objetivo, parte del gasto del hogar). */
  progress?: number;
};

/** Lista de cuentas / objetivos / personas: una fila por ítem, aireada. */
export function AccountRows({ items }: { items: AccountRowItem[] }) {
  const { colors, isDark } = useTheme();
  const haptics = useHaptics();
  const accent = isDark ? '#7FCB9C' : colors.primary;

  return (
    <View style={[s.rowsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {items.map((it, i) => {
        const tint = it.color ?? accent;
        return (
          <Pressable
            key={it.key}
            onPress={it.onPress ? () => { haptics.light(); it.onPress?.(); } : undefined}
            style={({ pressed }) => [
              s.accRow,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              pressed && it.onPress && { opacity: 0.7 },
            ]}
          >
            <View style={s.accTop}>
              <View style={[s.accIcon, { backgroundColor: tint + '22' }]}>
                {it.icon ? (
                  <Ionicons name={it.icon} size={19} color={tint} />
                ) : (
                  <Text style={[s.accInitial, { color: tint }]}>{it.initial ?? it.title[0]?.toUpperCase()}</Text>
                )}
              </View>
              <View style={s.actInfo}>
                <Text style={[s.actTitle, { color: colors.textPrimary }]} numberOfLines={1}>{it.title}</Text>
                <Text style={[s.actDetail, { color: colors.textSecondary }]} numberOfLines={1}>{it.detail}</Text>
              </View>
              <View style={s.actRight}>
                <Text style={[s.accAmount, { color: colors.textPrimary }]} numberOfLines={1}>{it.amount}</Text>
                {it.actionLabel && it.onAction ? (
                  <Pressable onPress={() => { haptics.light(); it.onAction?.(); }} hitSlop={8}>
                    <Text style={[s.accAction, { color: accent }]}>{it.actionLabel}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {it.progress !== undefined ? (
              <View style={[s.meter, { backgroundColor: colors.border, marginTop: 10 }]}>
                <View style={[s.meterFill, { width: `${Math.max(0, Math.min(100, it.progress))}%`, backgroundColor: tint }]} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export type ActivityItem = {
  key: string;
  icon: IconName;
  iconColor?: string;
  title: string;
  detail: string;
  amount: string;
  tone: 'in' | 'out' | 'neutral';
  tag?: string;
  onPress?: () => void;
};

export function ActivityList({ items, emptyText }: { items: ActivityItem[]; emptyText: string }) {
  const { colors, isDark } = useTheme();
  const haptics = useHaptics();
  const iconBg = isDark ? '#20352A' : colors.primaryLight;
  const accent = isDark ? '#7FCB9C' : colors.primary;

  if (items.length === 0) {
    return (
      <View style={s.empty}>
        <Ionicons name="receipt-outline" size={28} color={colors.textTertiary} />
        <Text style={[s.emptyText, { color: colors.textSecondary }]}>{emptyText}</Text>
      </View>
    );
  }

  return (
    <View>
      {items.map((it, i) => (
        <Pressable
          key={it.key}
          onPress={it.onPress ? () => { haptics.light(); it.onPress?.(); } : undefined}
          style={({ pressed }) => [
            s.actRow,
            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
            pressed && it.onPress && { opacity: 0.7 },
          ]}
        >
          <View style={[s.actIcon, { backgroundColor: iconBg }]}>
            <Ionicons name={it.icon} size={20} color={it.iconColor ?? accent} />
          </View>
          <View style={s.actInfo}>
            <Text style={[s.actTitle, { color: colors.textPrimary }]} numberOfLines={1}>{it.title}</Text>
            <Text style={[s.actDetail, { color: colors.textSecondary }]} numberOfLines={1}>{it.detail}</Text>
          </View>
          <View style={s.actRight}>
            <Text
              style={[
                s.actAmount,
                { color: it.tone === 'in' ? colors.income : colors.textPrimary },
              ]}
              numberOfLines={1}
            >
              {it.amount}
            </Text>
            {it.tag ? <Text style={[s.actTag, { color: colors.textTertiary }]}>{it.tag}</Text> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  sectionTitle: { gap: 4 },
  title: { fontSize: 22, fontFamily: FontFamily.bold, letterSpacing: -0.4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  linkLabel: { fontSize: 16, fontFamily: FontFamily.semiBold },

  railCard: {
    width: RAIL_CARD_WIDTH,
    borderWidth: 1.5,
    borderRadius: 22,
    paddingVertical: 16,
    paddingLeft: 18,
    paddingRight: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  railBody: { flex: 1, minWidth: 0, gap: 3 },
  railTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  railTitle: { fontSize: 15, fontFamily: FontFamily.medium, flexShrink: 1 },
  railAmount: { fontSize: 22, fontFamily: FontFamily.bold, letterSpacing: -0.5 },
  railDetail: { fontSize: 12.5, fontFamily: FontFamily.regular, lineHeight: 17 },
  railBtn: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  railBtnLabel: { color: '#FFFFFF', fontSize: 14, fontFamily: FontFamily.semiBold },
  meter: { width: '100%', height: 6, borderRadius: 3, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 3 },

  rowsCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 16 },
  accRow: { paddingVertical: 14 },
  accTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  accIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  accInitial: { fontSize: 16, fontFamily: FontFamily.bold },
  accAmount: { fontSize: 16, fontFamily: FontFamily.semiBold },
  accAction: { fontSize: 12.5, fontFamily: FontFamily.semiBold },

  actRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  actIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actInfo: { flex: 1, minWidth: 0, gap: 2 },
  actTitle: { fontSize: 15, fontFamily: FontFamily.medium },
  actDetail: { fontSize: 12.5, fontFamily: FontFamily.regular },
  actRight: { alignItems: 'flex-end', gap: 2, flexShrink: 0 },
  actAmount: { fontSize: 15, fontFamily: FontFamily.semiBold },
  actTag: { fontSize: 11.5, fontFamily: FontFamily.medium },

  empty: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 20 },
  emptyText: { fontSize: 13, fontFamily: FontFamily.regular, textAlign: 'center', lineHeight: 19 },
});
