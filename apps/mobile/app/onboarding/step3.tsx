import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
} from 'react-native';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import type { Currency } from '@fiaka/shared';

type Props = { onNext: () => void; onBack: () => void };

const CURRENCIES: Array<{ value: Currency; label: string; flag: string; symbol: string }> = [
  { value: 'ARS', label: 'Peso argentino',    flag: '🇦🇷', symbol: '$'   },
  { value: 'USD', label: 'Dólar',             flag: '🇺🇸', symbol: 'US$' },
  { value: 'BRL', label: 'Real brasileño',    flag: '🇧🇷', symbol: 'R$'  },
  { value: 'CLP', label: 'Peso chileno',      flag: '🇨🇱', symbol: 'CL$' },
  { value: 'COP', label: 'Peso colombiano',   flag: '🇨🇴', symbol: 'CO$' },
  { value: 'UYU', label: 'Peso uruguayo',     flag: '🇺🇾', symbol: '$U'  },
  { value: 'PEN', label: 'Sol peruano',       flag: '🇵🇪', symbol: 'S/'  },
  { value: 'GBP', label: 'Libra esterlina',   flag: '🇬🇧', symbol: '£'   },
];

export default function OnboardingStep3({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user, setUser } = useAuthStore();
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(user?.moneda_preferida ?? 'ARS');
  async function handleContinue() {
    // Avanzar inmediatamente con actualización local optimista
    if (user) setUser({ ...user, moneda_preferida: selectedCurrency });
    onNext();
    // Guardar en la DB en background
    if (!user) return;
    try {
      const updated = await UserService.updateProfile(user.id, {
        nombre: user.nombre,
        moneda_preferida: selectedCurrency,
        biometrico_activo: user.biometrico_activo,
        notificaciones_config: user.notificaciones_config,
      });
      setUser(updated as Parameters<typeof setUser>[0]);
    } catch { /* best effort */ }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Text style={s.emoji}>💰</Text>
      <Text style={s.title}>Tu moneda</Text>
      <Text style={s.subtitle}>Elegí la moneda principal con la que vas a operar</Text>

      <ScrollView style={s.list} showsVerticalScrollIndicator={false}>
        {CURRENCIES.map((currency) => {
          const selected = selectedCurrency === currency.value;
          return (
            <Pressable
              key={currency.value}
              style={[
                s.currencyCard,
                selected && { borderColor: colors.primary, backgroundColor: colors.primaryLight },
              ]}
              onPress={() => setSelectedCurrency(currency.value)}
            >
              <Text style={s.flag}>{currency.flag}</Text>
              <View style={s.currencyInfo}>
                <Text style={[Typography.headingSmall, { color: selected ? colors.primary : colors.textPrimary }]}>
                  {currency.value}
                  <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
                    {'  '}{currency.symbol}
                  </Text>
                </Text>
                <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
                  {currency.label}
                </Text>
              </View>
              {selected && (
                <Text style={{ color: colors.primary, fontSize: 20 }}>✓</Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={s.actions}>
        <Pressable
          style={({ pressed }) => [s.button, pressed && { opacity: 0.85 }]}
          onPress={handleContinue}
        >
          <Text style={s.buttonText}>Continuar</Text>
        </Pressable>
        <Pressable style={s.backButton} onPress={onBack}>
          <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6] },
    emoji: { fontSize: 48, textAlign: 'center', marginBottom: Spacing[3] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },
    list: { flex: 1 },
    currencyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      marginBottom: Spacing[3],
      borderWidth: 2,
      borderColor: colors.border,
      gap: Spacing[3],
    },
    flag: { fontSize: 28 },
    currencyInfo: { flex: 1 },
    actions: { gap: Spacing[2], paddingTop: Spacing[4] },
    button: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    backButton: { alignItems: 'center', padding: Spacing[3] },
  });
