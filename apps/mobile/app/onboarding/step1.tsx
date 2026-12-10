import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import Animated from 'react-native-reanimated';

import { EntryButton, EntryField, EntryScreen, SheetFooter, entryStyles, rise } from '@/src/components/entry/EntryUI';
import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { AuthService } from '@/src/services/auth.service';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

type Props = { onNext: () => void };

export default function OnboardingStep1({ onNext }: Props) {
  const { colors } = useTheme();
  const { user, session, setUser } = useAuthStore();
  const [apodo, setApodo] = useState(user?.apodo ?? user?.nombre ?? '');

  function handleContinue() {
    const trimmed = apodo.trim();
    const userId = user?.id ?? session?.user?.id;

    if (user && trimmed) setUser({ ...user, apodo: trimmed });
    onNext();

    if (!userId || !trimmed) return;
    UserService.updateProfile(userId, {
      nombre: user?.nombre ?? trimmed,
      apodo: trimmed,
      moneda_preferida: 'ARS', // por ahora solo pesos (ver spec de cuentas en CLAUDE.md)
      biometrico_activo: user?.biometrico_activo ?? false,
      notificaciones_config: user?.notificaciones_config ?? {
        egresos_recurrentes: true,
        presupuesto_80: true,
        presupuesto_100: true,
        gasto_compartido: true,
        resumen_semanal: true,
        limite_personalizado: false,
        recordatorio_diario: true,
      },
    }).then((updated) => setUser(updated as Parameters<typeof setUser>[0])).catch(() => {});
  }

  const shown = apodo.trim() || 'Tu nombre';

  return (
    <EntryScreen step={1} title="¿Cómo te llamamos?" lede="Así te saluda la app y así te ven si compartís un hogar.">
      <Animated.View entering={rise(0)}>
        <EntryField
          label="Tu nombre o apodo"
          big
          value={apodo}
          onChangeText={setApodo}
          autoCapitalize="words"
          autoComplete="given-name"
          autoFocus
          onSubmitEditing={handleContinue}
        />
      </Animated.View>

      <Animated.View entering={rise(1)} style={s.preview}>
        <Text style={[s.previewLabel, { color: colors.textSecondary }]}>Así te ven en tu hogar</Text>
        <View style={[entryStyles.group, s.previewRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[s.avatar, { backgroundColor: colors.primary }]}>
            <Text style={[s.avatarText, { color: colors.onBrand }]}>{shown.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={s.previewText}>
            <Text style={[s.previewName, { color: colors.textPrimary }]} numberOfLines={1}>{shown}</Text>
            <Text style={[s.previewSub, { color: colors.textSecondary }]}>Pagó el súper · hace un rato</Text>
          </View>
          <Text style={[s.previewName, entryStyles.num, { color: colors.textPrimary }]}>$ 24.800</Text>
        </View>
      </Animated.View>

      <SheetFooter>
        <EntryButton label="Continuar" onPress={handleContinue} />
        <EntryButton variant="quiet" label="Usar otra cuenta" onPress={() => AuthService.signOut()} />
      </SheetFooter>
    </EntryScreen>
  );
}

const s = StyleSheet.create({
  preview: { marginTop: 32, gap: 8 },
  previewLabel: { fontFamily: FontFamily.medium, fontSize: 14 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  avatar: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: FontFamily.bold, fontSize: 18 },
  previewText: { flex: 1, minWidth: 0, gap: 2 },
  previewName: { fontFamily: FontFamily.semiBold, fontSize: 16 },
  previewSub: { fontFamily: FontFamily.regular, fontSize: 13 },
});
