import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spinner } from '@/src/components/ui/Spinner';

import * as Notifications from 'expo-notifications';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = { onNext: () => void; onBack: () => void };
type IconName = React.ComponentProps<typeof Ionicons>['name'];

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'calendar-outline', text: 'Egresos recurrentes próximos a vencer' },
  { icon: 'stats-chart-outline', text: 'Alertas cuando superás el 80% del presupuesto' },
  { icon: 'home-outline', text: 'Nuevos gastos del hogar en tiempo real' },
  { icon: 'list-outline', text: 'Resumen semanal de tus gastos' },
];

export default function OnboardingStep4({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);

  async function handleEnableNotifications() {
    if (Platform.OS === 'web') { onNext(); return; }
    setIsLoading(true);
    let status: string | null = null;
    try {
      ({ status } = await Notifications.requestPermissionsAsync());
    } catch {
      // El usuario puede rechazar las notificaciones — continuar de todas formas
    }
    setIsLoading(false);
    onNext();

    // El token push se registra en segundo plano. Antes se esperaba acá y
    // `getExpoPushTokenAsync` puede quedarse colgado (sin red, o sin el
    // proyecto de push configurado): el usuario aceptaba y la pantalla no
    // avanzaba nunca.
    if (status === 'granted' && user) {
      const userId = user.id;
      const platform = Platform.OS === 'ios' ? 'ios' : 'android';
      Notifications.getExpoPushTokenAsync()
        .then((token) => (token.data ? UserService.savePushToken(userId, token.data, platform) : undefined))
        .catch(() => {});
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Ionicons name="notifications-outline" size={48} color={colors.primary} style={s.icon} />
      <Text style={s.title}>Notificaciones</Text>
      <Text style={s.subtitle}>
        Activá las notificaciones para recibir alertas de egresos recurrentes, límites de
        presupuesto y resúmenes semanales
      </Text>

      <View style={s.featureList}>
        {FEATURES.map((feature) => (
          <View key={feature.text} style={s.feature}>
            <Ionicons name={feature.icon} size={22} color={colors.textSecondary} style={s.featureIcon} />
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]}>
              {feature.text}
            </Text>
          </View>
        ))}
      </View>

      <View style={s.actions}>
        <Pressable
          style={s.button}
          onPress={handleEnableNotifications}
          disabled={isLoading}
        >
          {isLoading ? (
            <Spinner color="#fff" />
          ) : (
            <Text style={s.buttonText}>Activar notificaciones</Text>
          )}
        </Pressable>

        <Pressable style={s.skipButton} onPress={onNext}>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
            Ahora no
          </Text>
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
    icon: { alignSelf: 'center', marginTop: Spacing[6], marginBottom: Spacing[3] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },
    featureList: { flex: 1, gap: Spacing[4] },
    feature: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3] },
    featureIcon: { width: 24, textAlign: 'center' },
    actions: { gap: Spacing[2], paddingTop: Spacing[4] },
    button: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    skipButton: { alignItems: 'center', padding: Spacing[3] },
    backButton: { alignItems: 'center', padding: Spacing[2] },
  });
