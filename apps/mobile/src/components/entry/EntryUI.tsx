import { useEffect, useState, type ReactNode } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, type TextInputProps, type StyleProp, type ViewStyle } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Spinner } from '@/src/components/ui/Spinner';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

// Entrada v3 (prototipo aprobado 2026-12-10): fondo verde, hoja crema abajo.
// Movimiento: ease-out fuerte, nada de ease-in, apretado 0.97 y respeta
// "reducir movimiento" del sistema.
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const RISE_DELAYS = [0, 60, 110, 150];

/** Entrada escalonada de los bloques de la hoja (sube 12px y aparece). */
export function rise(order = 0) {
  return FadeInDown.duration(480)
    .delay(RISE_DELAYS[order] ?? 150)
    .easing(EASE_OUT)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] })
    .reduceMotion(ReduceMotion.System);
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function usePressScale(to = 0.97) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const cfg = { duration: 140, easing: EASE_OUT, reduceMotion: ReduceMotion.System };
  return {
    style,
    onPressIn: () => scale.set(withTiming(to, cfg)),
    onPressOut: () => scale.set(withTiming(1, cfg)),
  };
}

type Colors = ReturnType<typeof useTheme>['colors'];

/** Pressable con el apretado de la entrada; el resto de las props pasan tal cual. */
export function PressScale({
  style,
  scaleTo,
  children,
  ...rest
}: React.ComponentProps<typeof Pressable> & { style?: StyleProp<ViewStyle>; scaleTo?: number; children: ReactNode }) {
  const press = usePressScale(scaleTo);
  return (
    <AnimatedPressable {...rest} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[style, press.style]}>
      {children}
    </AnimatedPressable>
  );
}

// ─── Fondo ───────────────────────────────────────────────────────────────────

/** Degradado radial desde arriba a la derecha (como el prototipo). */
export function EntryBackdrop({ glow = false }: { glow?: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="entryBg" cx="100%" cy="0%" rx="120%" ry="60%" fx="100%" fy="0%">
          <Stop offset="0" stopColor={colors.entryTop} />
          <Stop offset="0.52" stopColor={colors.entryMid} />
          <Stop offset="1" stopColor={colors.entryBottom} />
        </RadialGradient>
        <RadialGradient id="entryGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.onBrandMuted} stopOpacity={0.18} />
          <Stop offset="0.7" stopColor={colors.onBrandMuted} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#entryBg)" />
      {glow && <Rect x="45%" y="60" width="420" height="420" fill="url(#entryGlow)" />}
    </Svg>
  );
}

// ─── Botones ─────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'cream' | 'ghost' | 'google' | 'quiet';

function variantColors(v: Variant, c: Colors): { box: ViewStyle; text: string } {
  switch (v) {
    case 'primary':
      return { box: { backgroundColor: c.primary, boxShadow: `0 8px 20px -6px ${c.shadowPrimary}` }, text: c.onBrand };
    case 'cream':
      return { box: { backgroundColor: c.onBrandSurface, boxShadow: `0 12px 28px -8px ${c.shadowDeep}` }, text: c.entryMid };
    case 'ghost':
      return { box: { borderWidth: 1, borderColor: c.onBrandLine }, text: c.onBrand };
    case 'google':
      return { box: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, text: c.textPrimary };
    case 'quiet':
      return { box: { height: 44 }, text: c.textSecondary };
  }
}

export function EntryButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const v = variantColors(variant, colors);
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled || loading}
      style={[s.btn, v.box, disabled && s.disabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
    >
      {loading ? (
        <Spinner color={v.text} />
      ) : (
        <>
          {variant === 'google' && <GoogleLogo />}
          <Text style={[s.btnText, { color: v.text }, variant === 'quiet' && s.quietText]}>{label}</Text>
        </>
      )}
    </PressScale>
  );
}

function GoogleLogo() {
  // Colores oficiales del logo de Google: no son del tema.
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z" />
      <Path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.8 0-5.2-1.9-6.1-4.5H2.2v2.8A11 11 0 0 0 12 23z" />
      <Path fill="#FBBC05" d="M5.9 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.2a11 11 0 0 0 0 9.9l3.7-2.8z" />
      <Path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.1 1.6l3.1-3.1A11 11 0 0 0 2.2 7.1l3.7 2.8C6.8 7.3 9.2 5.4 12 5.4z" />
    </Svg>
  );
}

// ─── Campos ──────────────────────────────────────────────────────────────────

export function EntryField({
  label,
  hint,
  secure = false,
  big = false,
  inputStyle,
  ...input
}: Omit<TextInputProps, 'secureTextEntry' | 'onFocus' | 'onBlur' | 'style'> & {
  label: string;
  hint?: string;
  secure?: boolean;
  big?: boolean;
  inputStyle?: TextInputProps['style'];
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View style={s.field}>
      <Text style={[s.label, { color: colors.textPrimary }]}>{label}</Text>
      <View style={[s.inputWrap, focused && { boxShadow: `0 0 0 4px ${colors.focusRing}` }]}>
        <TextInput
          {...input}
          accessibilityLabel={label}
          secureTextEntry={secure && !visible}
          placeholderTextColor={colors.textTertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            s.input,
            big && s.inputBig,
            { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: focused ? colors.primary : colors.border },
            secure && { paddingRight: 84 },
            inputStyle,
          ]}
        />
        {secure && (
          <Pressable
            onPress={() => setVisible((x) => !x)}
            style={s.toggle}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            <Text style={[s.toggleText, { color: colors.primary }]}>{visible ? 'Ocultar' : 'Ver'}</Text>
          </Pressable>
        )}
      </View>
      {hint ? <Text style={[s.hint, { color: colors.textSecondary }]}>{hint}</Text> : null}
    </View>
  );
}

export function Divider({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={s.divider}>
      <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
      <Text style={[s.dividerText, { color: colors.textSecondary }]}>{label}</Text>
      <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
    </View>
  );
}

/** Aviso de error dentro de la hoja (reemplaza a los banners viejos). */
export function EntryNotice({ text, tone = 'error' }: { text: string; tone?: 'error' | 'success' }) {
  const { colors } = useTheme();
  const fg = tone === 'error' ? colors.error : colors.success;
  const bg = tone === 'error' ? colors.errorLight : colors.successLight;
  return (
    <Animated.View entering={rise()} style={[s.notice, { backgroundColor: bg }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name={tone === 'error' ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={18} color={fg} />
      <Text style={[s.noticeText, { color: fg }]}>{text}</Text>
    </Animated.View>
  );
}

// ─── Encabezado ──────────────────────────────────────────────────────────────

export function StepBar({ step, total = 4 }: { step: number; total?: number }) {
  const { colors } = useTheme();
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.set(withDelay(120, withTiming(1, { duration: 700, easing: EASE_OUT, reduceMotion: ReduceMotion.System })));
  }, [fill]);
  const nowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.get() }] }));

  return (
    <View
      style={s.bar}
      accessibilityRole="progressbar"
      accessibilityLabel={`Paso ${step} de ${total}`}
      accessibilityValue={{ min: 1, max: total, now: step }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[s.seg, { backgroundColor: i < step - 1 ? colors.onBrand : colors.onBrandFaint }]}>
          {i === step - 1 && (
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.onBrand, transformOrigin: 'left' }, nowStyle]} />
          )}
        </View>
      ))}
    </View>
  );
}

export function BackLink({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} style={s.back} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={4}>
      <Ionicons name="chevron-back" size={20} color={colors.onBrandMuted} />
      <Text style={[s.backText, { color: colors.onBrandMuted }]}>Volver</Text>
    </PressScale>
  );
}

/**
 * Pantalla de la entrada: arriba el verde con barra de pasos, "Volver",
 * título y bajada; abajo la hoja crema que scrollea. Un hijo con
 * `marginTop: 'auto'` queda pegado al pie de la hoja.
 */
export function EntryScreen({
  step,
  onBack,
  title,
  lede,
  topExtra,
  overlay,
  children,
}: {
  step?: number;
  onBack?: () => void;
  title: string;
  lede?: string;
  topExtra?: ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={s.screen}>
      <EntryBackdrop />
      <View style={[s.top, { paddingTop: insets.top + 12 }]}>
        {step ? <StepBar step={step} /> : null}
        <View style={[s.nav, !step && { marginTop: 0 }]}>{onBack ? <BackLink onPress={onBack} /> : null}</View>
        <Text style={[s.title, { color: colors.onBrand }]} accessibilityRole="header">{title}</Text>
        {lede ? <Text style={[s.lede, { color: colors.onBrandMuted }]}>{lede}</Text> : null}
        {topExtra}
      </View>
      <View style={[s.sheet, { backgroundColor: colors.background, boxShadow: `0 -12px 32px ${colors.shadowDeep}` }]}>
        <ScrollView
          contentContainerStyle={[s.sheetContent, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>
      {overlay}
    </View>
  );
}

/** Bloque del pie de la hoja (botones), pegado abajo. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <Animated.View entering={rise(2)} style={s.footer}>
      {children}
    </Animated.View>
  );
}

export const entryStyles = StyleSheet.create({
  /** Tarjeta blanca agrupada (lista de opciones, filas de saldo). */
  group: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  num: { fontVariant: ['tabular-nums'] },
});

const s = StyleSheet.create({
  screen: { flex: 1 },
  top: { paddingHorizontal: 24, paddingBottom: 32 },
  bar: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  nav: { height: 44, marginTop: 12, justifyContent: 'center', alignItems: 'flex-start' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, marginLeft: -8, paddingHorizontal: 8, borderRadius: 12 },
  backText: { fontFamily: FontFamily.medium, fontSize: 15 },
  title: { marginTop: 8, fontFamily: FontFamily.bold, fontSize: 34, lineHeight: 38, letterSpacing: -0.7 },
  lede: { marginTop: 8, fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 23, maxWidth: 320 },
  sheet: { flex: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  sheetContent: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24 },
  footer: { marginTop: 'auto', paddingTop: 24, gap: 8 },
  btn: { height: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  btnText: { fontFamily: FontFamily.semiBold, fontSize: 16 },
  quietText: { fontFamily: FontFamily.medium, fontSize: 15 },
  disabled: { opacity: 0.5 },
  field: { gap: 8 },
  label: { fontFamily: FontFamily.medium, fontSize: 14 },
  inputWrap: { borderRadius: 14 },
  input: { height: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, fontFamily: FontFamily.regular, fontSize: 16 },
  inputBig: { height: 60, fontFamily: FontFamily.semiBold, fontSize: 20 },
  toggle: { position: 'absolute', right: 4, top: 4, height: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 10 },
  toggleText: { fontFamily: FontFamily.semiBold, fontSize: 14 },
  hint: { fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 18 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 24 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontFamily: FontFamily.regular, fontSize: 14 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 14, padding: 12, marginBottom: 16 },
  noticeText: { flex: 1, fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
});
