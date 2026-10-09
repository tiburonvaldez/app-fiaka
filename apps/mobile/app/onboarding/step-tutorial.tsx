import { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily, Spacing } from '@/src/theme';
import {
  AccountsVisual,
  BudgetsVisual,
  CardsVisual,
  HouseholdVisual,
  QuickAddVisual,
} from '@/src/components/onboarding/TutorialVisuals';

type Props = { onNext: () => void; onBack: () => void };

// ─── Pasos ────────────────────────────────────────────────────────────────────
// Ilustraciones hechas con la UI de la app y datos de ejemplo (ver
// TutorialVisuals) — antes eran capturas de pantalla borrosas con datos reales.

const TUTORIAL_STEPS = [
  {
    Visual: AccountsVisual,
    title: 'Toda tu plata, de un vistazo',
    description: 'Cuánto tenés en efectivo, en el banco y ahorrado, cada cosa en su pestaña. Y lo que entró y salió en el mes.',
  },
  {
    Visual: QuickAddVisual,
    title: 'Cargá un gasto en segundos',
    description: 'Tocá el botón +, poné el monto, elegí categoría y con qué pagaste. Listo.',
  },
  {
    Visual: CardsVisual,
    title: 'Tarjetas y cuotas, sin sorpresas',
    description: 'Cada mes cuenta solo la cuota que te toca, y ves cuánto vas a pagar en el próximo resumen.',
  },
  {
    Visual: BudgetsVisual,
    title: 'Ponele un tope a cada gasto',
    description: 'Armá presupuestos y objetivos de ahorro. Te avisamos antes de pasarte.',
  },
  {
    Visual: HouseholdVisual,
    title: 'Compartí los gastos de la casa',
    description: 'Creá un hogar, invitá con un código y vean juntos quién gastó qué, sin planillas.',
  },
];

// ─── Componente principal ─────────────────────────────────────────────────────

export default function OnboardingStepTutorial({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const haptics = useHaptics();
  const scrollRef = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [step, setStep] = useState(0);

  const isLast = step === TUTORIAL_STEPS.length - 1;
  const s = styles(colors);

  function goTo(index: number) {
    haptics.light();
    scrollRef.current?.scrollTo({ x: index * width, animated: true });
    setStep(index);
  }

  return (
    <View style={s.container} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / width);
            setStep((prev) => (prev === idx ? prev : Math.max(0, Math.min(idx, TUTORIAL_STEPS.length - 1))));
          }}
          style={{ flexGrow: 0 }}
        >
          {TUTORIAL_STEPS.map(({ Visual, title, description }) => (
            <View key={title} style={[s.page, { width }]}>
              <View style={s.visual}>
                <Visual />
              </View>
              <Text style={s.title}>{title}</Text>
              <Text style={s.description}>{description}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      <View style={s.footer}>
        <View style={s.dots}>
          {TUTORIAL_STEPS.map((_, i) => (
            <Pressable key={i} onPress={() => goTo(i)} hitSlop={6}>
              <View style={[s.dot, { backgroundColor: i === step ? colors.primary : colors.border, width: i === step ? 20 : 7 }]} />
            </Pressable>
          ))}
        </View>

        <Pressable
          style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
          onPress={() => (isLast ? onNext() : goTo(step + 1))}
        >
          <Text style={s.btnPrimaryText}>{isLast ? 'Empezar' : 'Siguiente'}</Text>
        </Pressable>

        <View style={s.secondaryRow}>
          <Pressable style={s.linkBtn} onPress={() => (step > 0 ? goTo(step - 1) : onBack())}>
            <Text style={[s.link, { color: colors.textTertiary }]}>{step > 0 ? 'Anterior' : 'Volver'}</Text>
          </Pressable>
          {!isLast && (
            <Pressable style={s.linkBtn} onPress={onNext}>
              <Text style={[s.link, { color: colors.textTertiary }]}>Saltar recorrido</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, justifyContent: 'space-between' },
    page: { paddingHorizontal: Spacing[6], paddingTop: Spacing[4] },
    visual: { marginBottom: Spacing[6] },
    title: { fontSize: 24, fontFamily: FontFamily.bold, letterSpacing: -0.5, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    description: { fontSize: 15, fontFamily: FontFamily.regular, color: colors.textSecondary, textAlign: 'center', lineHeight: 22 },
    footer: { paddingHorizontal: Spacing[6], paddingBottom: Spacing[4], gap: Spacing[4] },
    dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
    dot: { height: 7, borderRadius: 4 },
    btnPrimary: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
    btnPrimaryText: { fontSize: 16, fontFamily: FontFamily.semiBold, color: '#FFFFFF' },
    secondaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
    linkBtn: { padding: Spacing[2] },
    link: { fontSize: 14, fontFamily: FontFamily.medium },
  });
