import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import type { Currency } from '@fiaka/shared';

type Props = { onNext: () => void; onBack: () => void };

const CURRENCIES: Array<{ value: Currency; label: string; symbol: string }> = [
  { value: 'ARS', label: 'Peso argentino', symbol: '$' },
  { value: 'USD', label: 'Dólar', symbol: 'US$' },
  { value: 'EUR', label: 'Euro', symbol: '€' },
];

export default function OnboardingStep3({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user, setUser } = useAuthStore();
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(user?.moneda_preferida ?? 'ARS');
  const [isLoading, setIsLoading] = useState(false);

  async function handleContinue() {
    if (!user) return;
    setIsLoading(true);
    try {
      const updated = await UserService.updateProfile(user.id, {
        nombre: user.nombre,
        moneda_preferida: selectedCurrency,
        biometrico_activo: user.biometrico_activo,
        notificaciones_config: user.notificaciones_config,
      });
      setUser(updated as Parameters<typeof setUser>[0]);
      onNext();
    } catch {
      Alert.alert('Error', 'No se pudo guardar la configuración');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Text style={s.emoji}>💰</Text>
      <Text style={s.title}>Tu moneda</Text>
      <Text style={s.subtitle}>Elegí la moneda principal con la que vas a operar</Text>

      <ScrollView style={s.list} showsVerticalScrollIndicator={false}>
        {CURRENCIES.map((currency) => (
          <TouchableOpacity
            key={currency.value}
            style={[
              s.currencyCard,
              selectedCurrency === currency.value && {
                borderColor: colors.primary,
                backgroundColor: colors.primaryLight,
              },
            ]}
            onPress={() => setSelectedCurrency(currency.value)}
          >
            <Text style={s.currencySymbol}>{currency.symbol}</Text>
            <View style={s.currencyInfo}>
              <Text
                style={[
                  Typography.headingSmall,
                  { color: selectedCurrency === currency.value ? colors.primary : colors.textPrimary },
                ]}
              >
                {currency.value}
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
                {currency.label}
              </Text>
            </View>
            {selectedCurrency === currency.value && (
              <Text style={{ color: colors.primary, fontSize: 20 }}>✓</Text>
            )}
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={s.actions}>
        <TouchableOpacity style={s.button} onPress={handleContinue} disabled={isLoading}>
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.buttonText}>Continuar</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={s.backButton} onPress={onBack}>
          <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
        </TouchableOpacity>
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
    currencySymbol: { fontSize: 28, width: 40, textAlign: 'center', color: colors.textPrimary },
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
