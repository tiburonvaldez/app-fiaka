import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import * as Notifications from 'expo-notifications';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = { onNext: () => void; onBack: () => void };

export default function OnboardingStep4({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);

  async function handleEnableNotifications() {
    if (Platform.OS === 'web') { onNext(); return; }
    setIsLoading(true);
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted' && user) {
        const token = await Notifications.getExpoPushTokenAsync();
        if (token.data) {
          const platform = Platform.OS === 'ios' ? 'ios' : 'android';
          await UserService.savePushToken(user.id, token.data, platform);
        }
      }
    } catch {
      // El usuario puede rechazar las notificaciones — continuar de todas formas
    } finally {
      setIsLoading(false);
      onNext();
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Text style={s.emoji}>🔔</Text>
      <Text style={s.title}>Notificaciones</Text>
      <Text style={s.subtitle}>
        Activá las notificaciones para recibir alertas de egresos recurrentes, límites de
        presupuesto y resúmenes semanales
      </Text>

      <View style={s.featureList}>
        {[
          { emoji: '📅', text: 'Egresos recurrentes próximos a vencer' },
          { emoji: '📊', text: 'Alertas cuando superás el 80% del presupuesto' },
          { emoji: '🏠', text: 'Nuevos gastos del hogar en tiempo real' },
          { emoji: '📋', text: 'Resumen semanal de tus gastos' },
        ].map((feature) => (
          <View key={feature.text} style={s.feature}>
            <Text style={s.featureEmoji}>{feature.emoji}</Text>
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
    emoji: { fontSize: 48, textAlign: 'center', marginTop: Spacing[6], marginBottom: Spacing[3] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },
    featureList: { flex: 1, gap: Spacing[4] },
    feature: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3] },
    featureEmoji: { fontSize: 24 },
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
