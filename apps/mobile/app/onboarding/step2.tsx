import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Spinner } from '@/src/components/ui/Spinner';

import { useAuthStore } from '@/src/stores/auth.store';
import { HouseholdService } from '@/src/services/household.service';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError, notifyInfo } from '@/src/utils/notify';

type Props = { onNext: () => void; onBack: () => void };

export default function OnboardingStep2({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const { setCurrentHousehold } = useHouseholdStore();
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');
  const [householdName, setHouseholdName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleCreate() {
    if (!householdName.trim() || !user) return;
    setIsLoading(true);
    try {
      const household = await HouseholdService.create({ nombre: householdName.trim() }, user.id);
      setCurrentHousehold(household);
      onNext();
    } catch {
      notifyError('No se pudo crear el hogar');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleJoin() {
    if (!inviteCode.trim() || !user) return;
    setIsLoading(true);
    try {
      const result = await HouseholdService.joinByCode(inviteCode.trim(), user.id);
      if (result.pendingApproval) {
        notifyInfo('Solicitud enviada — el admin del hogar debe aprobar tu ingreso');
        onNext();
      } else {
        setCurrentHousehold(result.household);
        onNext();
      }
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Código inválido');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  if (mode === 'choose') {
    return (
      <View style={s.container}>
        <Ionicons name="home-outline" size={48} color={colors.primary} style={{ marginBottom: Spacing[3] }} />
        <Text style={s.title}>¿Compartís gastos con alguien?</Text>
        <Text style={s.subtitle}>
          Pareja, familia, compañeros de depto. Cada uno ve lo que puso y quién le debe a quién.
        </Text>

        <Pressable style={s.optionCard} onPress={() => setMode('create')}>
          <Ionicons name="sparkles-outline" size={28} color={colors.primary} style={s.optionIcon} />
          <View style={s.optionText}>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Crear un hogar
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Soy el primero en usar Fiaka y después invito al resto
            </Text>
          </View>
        </Pressable>

        <Pressable style={s.optionCard} onPress={() => setMode('join')}>
          <Ionicons name="link-outline" size={28} color={colors.primary} style={s.optionIcon} />
          <View style={s.optionText}>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Tengo un código de invitación
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Me lo pasó alguien que ya usa Fiaka
            </Text>
          </View>
        </Pressable>

        {/* Es el último paso: "Ahora no" termina el onboarding */}
        <Pressable
          style={[s.skipButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={onNext}
        >
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
            Ahora no
          </Text>
        </Pressable>

        <Pressable style={s.backButton} onPress={onBack}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  if (mode === 'create') {
    return (
      <View style={s.container}>
        <Ionicons name="sparkles-outline" size={48} color={colors.primary} style={{ marginBottom: Spacing[3] }} />
        <Text style={s.title}>Crear hogar</Text>
        <TextInput
          style={s.input}
          placeholder="Nombre del hogar (ej: Familia García)"
          placeholderTextColor={colors.textTertiary}
          value={householdName}
          onChangeText={setHouseholdName}
          autoFocus
          onBlur={() => {}}
        />
        <Pressable style={s.button} onPress={handleCreate} disabled={isLoading}>
          {isLoading ? <Spinner color="#fff" /> : <Text style={s.buttonText}>Crear</Text>}
        </Pressable>
        <Pressable style={s.backButton} onPress={() => setMode('choose')}>
          <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Ionicons name="link-outline" size={48} color={colors.primary} style={{ marginBottom: Spacing[3] }} />
      <Text style={s.title}>Unirme a un hogar</Text>
      <TextInput
        style={s.input}
        placeholder="Código de 6 dígitos"
        placeholderTextColor={colors.textTertiary}
        value={inviteCode}
        onChangeText={setInviteCode}
        keyboardType="number-pad"
        maxLength={6}
        autoFocus
        onBlur={() => {}}
      />
      <Pressable style={s.button} onPress={handleJoin} disabled={isLoading}>
        {isLoading ? <Spinner color="#fff" /> : <Text style={s.buttonText}>Unirme</Text>}
      </Pressable>
      <Pressable style={s.backButton} onPress={() => setMode('choose')}>
        <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
      </Pressable>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6], alignItems: 'center', justifyContent: 'center' },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },
    optionCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      marginBottom: Spacing[3],
      borderWidth: 1,
      borderColor: colors.border,
      gap: Spacing[3],
    },
    optionIcon: { width: 32, textAlign: 'center' },
    optionText: { flex: 1, gap: 2 },
    input: {
      width: '100%',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[5],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
      marginBottom: Spacing[4],
    },
    button: {
      width: '100%',
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginBottom: Spacing[3],
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    skipButton: {
      width: '100%',
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginTop: Spacing[4],
    },
    backButton: { padding: Spacing[3] },
  });
