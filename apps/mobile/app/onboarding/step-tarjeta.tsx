import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { EASE_OUT, EntryButton, EntryField, EntryScreen, PressScale, SheetFooter, entryStyles, rise } from '@/src/components/entry/EntryUI';
import { useAuthStore } from '@/src/stores/auth.store';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { BANKS, CARD_BRANDS, bankById, type CardBrand } from '@/src/constants/banks';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

type Props = { onNext: () => void; onBack: () => void };

function parseDay(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

/**
 * "¿Usás tarjeta de crédito?" — alta corta de UNA tarjeta para que las cuotas
 * caigan en el mes del vencimiento desde el primer gasto. Límite y alerta se
 * completan después en Métodos de pago (la alerta arranca en 80%, como allá).
 */
export default function OnboardingStepTarjeta({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const [uses, setUses] = useState<boolean | null>(null);
  const [banco, setBanco] = useState<string | null>(null);
  const [marca, setMarca] = useState<CardBrand | null>(null);
  const [alias, setAlias] = useState('');
  const [cierre, setCierre] = useState('');
  const [vence, setVence] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function handleContinue() {
    if (!uses) { onNext(); return; }
    if (!banco) { notifyError('Elegí el banco de la tarjeta'); return; }
    if (!alias.trim()) { notifyError('Ponele un nombre, ej. "Visa sueldo"'); return; }
    const diaCierre = parseDay(cierre);
    const diaVence = parseDay(vence);
    if (!diaCierre) { notifyError('El día de cierre debe estar entre 1 y 31'); return; }
    if (!diaVence) { notifyError('El día de vencimiento debe estar entre 1 y 31'); return; }
    if (!user) return;

    setIsSaving(true);
    try {
      // Volver desde el paso siguiente desmonta este y borra el estado: sin esto
      // la misma tarjeta se cargaría dos veces.
      const existing = await PaymentMethodService.getForUser(user.id);
      if (existing.some((m) => m.tipo === 'credito' && m.nombre.trim().toLowerCase() === alias.trim().toLowerCase())) {
        onNext();
        return;
      }
      await PaymentMethodService.create({
        nombre: alias.trim(),
        tipo: 'credito',
        banco,
        marca: marca ?? 'otra',
        dia_cierre: diaCierre,
        dia_vencimiento: diaVence,
        alerta_porcentaje: 80,
        color: bankById(banco)?.color ?? null,
      }, user.id);
      onNext();
    } catch {
      notifyError('No se pudo guardar la tarjeta. Podés sumarla después en Métodos de pago.');
    } finally {
      setIsSaving(false);
    }
  }

  const bank = bankById(banco);
  const brandName = CARD_BRANDS.find((b) => b.id === marca)?.nombre ?? '';

  return (
    <EntryScreen
      step={3}
      onBack={onBack}
      title={'¿Usás tarjeta\nde crédito?'}
      overlay={
        <CardPreview
          top={insets.top + 116}
          color={bank?.color ?? colors.brandDeep}
          dim={uses !== true}
          bankName={bank?.nombre ?? 'Tu banco'}
          alias={alias.trim() || 'Tu tarjeta'}
          cierre={cierre || '–'}
          vence={vence || '–'}
          brand={brandName}
        />
      }
    >
      <Animated.View entering={rise(0)}>
        <View style={[s.seg, { backgroundColor: colors.surfaceElevated }]} accessibilityRole="radiogroup">
          {([true, false] as const).map((v) => {
            const selected = uses === v;
            return (
              <PressScale
                key={String(v)}
                onPress={() => setUses(v)}
                style={[s.segBtn, selected && { backgroundColor: colors.surface, boxShadow: `0 4px 10px -4px ${colors.shadowSoft}` }]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text style={[s.segText, { color: selected ? colors.textPrimary : colors.textSecondary }]}>
                  {v ? 'Sí, agregar una' : 'No, por ahora'}
                </Text>
              </PressScale>
            );
          })}
        </View>
        <Text style={[s.hint, { color: colors.textSecondary }]}>Así cada cuota cae en el mes en que la pagás.</Text>
      </Animated.View>

      {uses === true && (
        <Animated.View entering={rise(1)} style={s.form}>
          <View style={s.block}>
            <Text style={[s.label, { color: colors.textPrimary }]}>Banco</Text>
            <View style={s.chips}>
              {BANKS.map((b) => (
                <Chip key={b.id} selected={banco === b.id} onPress={() => setBanco(b.id)} label={b.nombre} dot={b.color} />
              ))}
            </View>
          </View>

          <View style={s.block}>
            <Text style={[s.label, { color: colors.textPrimary }]}>Marca</Text>
            <View style={s.chips}>
              {CARD_BRANDS.map((m) => (
                <Chip key={m.id} selected={marca === m.id} onPress={() => setMarca(m.id)} label={m.nombre} grow />
              ))}
            </View>
          </View>

          <EntryField label="Nombre para reconocerla" value={alias} onChangeText={setAlias} placeholder="Visa sueldo" />

          <View style={s.days}>
            <View style={s.day}>
              <EntryField
                label="Día de cierre"
                value={cierre}
                onChangeText={(x) => setCierre(x.replace(/\D/g, '').slice(0, 2))}
                placeholder="25"
                keyboardType="number-pad"
                maxLength={2}
                inputStyle={entryStyles.num}
              />
            </View>
            <View style={s.day}>
              <EntryField
                label="Día de vencimiento"
                value={vence}
                onChangeText={(x) => setVence(x.replace(/\D/g, '').slice(0, 2))}
                placeholder="10"
                keyboardType="number-pad"
                maxLength={2}
                inputStyle={entryStyles.num}
              />
            </View>
          </View>
          <Text style={[s.hint, { color: colors.textSecondary }]}>Límite y alertas los completás después.</Text>
        </Animated.View>
      )}

      {uses === false && (
        <Animated.Text entering={rise(1)} style={[s.noText, { color: colors.textSecondary }]}>
          Ningún problema. Si después sacás una, la agregás desde{' '}
          <Text style={{ color: colors.textPrimary, fontFamily: FontFamily.semiBold }}>Métodos de pago</Text>.
        </Animated.Text>
      )}

      <SheetFooter>
        <EntryButton
          label={uses ? 'Guardar y seguir' : 'Continuar'}
          onPress={handleContinue}
          loading={isSaving}
          disabled={uses === null}
        />
      </SheetFooter>
    </EntryScreen>
  );
}

function Chip({ selected, onPress, label, dot, grow }: { selected: boolean; onPress: () => void; label: string; dot?: string; grow?: boolean }) {
  const { colors } = useTheme();
  return (
    <PressScale
      onPress={onPress}
      scaleTo={0.96}
      style={[
        s.chip,
        grow && s.chipGrow,
        selected ? { backgroundColor: colors.primary } : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      {dot && <View style={[s.dot, { backgroundColor: dot }]} />}
      <Text style={[s.chipText, { color: selected ? colors.onBrand : colors.textPrimary }]}>{label}</Text>
    </PressScale>
  );
}

/** Tarjeta de muestra que flota sobre el borde de la hoja y se arma con lo que cargás. */
function CardPreview({ top, color, dim, bankName, alias, cierre, vence, brand }: {
  top: number; color: string; dim: boolean; bankName: string; alias: string; cierre: string; vence: string; brand: string;
}) {
  const { colors } = useTheme();
  const opacity = useSharedValue(dim ? 0.35 : 1);
  useEffect(() => {
    opacity.set(withTiming(dim ? 0.35 : 1, { duration: 240, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
  }, [dim, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View entering={rise(2)} style={[s.cardWrap, { top }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[s.card, { backgroundColor: color, boxShadow: `0 24px 40px -12px ${colors.shadowDeep}` }, fade]}>
        <View style={s.cardRow}>
          <Text style={[s.cardBank, { color: colors.onBrand }]} numberOfLines={1}>{bankName}</Text>
          <View style={[s.cardChip, { backgroundColor: colors.onBrandLine }]} />
        </View>
        <View>
          <Text style={[s.cardAlias, { color: colors.onBrand }]} numberOfLines={1}>{alias}</Text>
          <View style={s.cardRow}>
            <Text style={[s.cardMeta, entryStyles.num, { color: colors.onBrand }]}>Cierra {cierre} · vence {vence}</Text>
            <Text style={[s.cardMeta, { color: colors.onBrand }]}>{brand}</Text>
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', padding: 4, borderRadius: 14 },
  segBtn: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segText: { fontFamily: FontFamily.semiBold, fontSize: 15 },
  hint: { marginTop: 8, fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 18 },
  form: { marginTop: 20, gap: 16 },
  block: { gap: 8 },
  label: { fontFamily: FontFamily.medium, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipGrow: { flexGrow: 1, justifyContent: 'center' },
  chipText: { fontFamily: FontFamily.medium, fontSize: 15 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  days: { flexDirection: 'row', gap: 12 },
  day: { flex: 1 },
  noText: { marginTop: 24, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 22 },
  cardWrap: { position: 'absolute', right: 20, zIndex: 3 },
  card: { width: 156, height: 98, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'space-between', transform: [{ rotate: '7deg' }] },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  cardBank: { flexShrink: 1, fontFamily: FontFamily.bold, fontSize: 12 },
  cardChip: { width: 22, height: 16, borderRadius: 4 },
  cardAlias: { fontFamily: FontFamily.bold, fontSize: 14 },
  cardMeta: { marginTop: 2, fontFamily: FontFamily.medium, fontSize: 11, opacity: 0.9 },
});
