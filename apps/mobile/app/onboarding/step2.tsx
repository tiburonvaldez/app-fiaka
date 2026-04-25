import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';

import { useAuthStore } from '@/src/stores/auth.store';
import { HouseholdService } from '@/src/services/household.service';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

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
      Alert.alert('Error', 'No se pudo crear el hogar');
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
        Alert.alert(
          'Solicitud enviada',
          'El admin del hogar debe aprobar tu ingreso. Te notificaremos cuando acepten.',
          [{ text: 'Entendido', onPress: onNext }]
        );
      } else {
        setCurrentHousehold(result.household);
        onNext();
      }
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Código inválido');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  if (mode === 'choose') {
    return (
      <View style={s.container}>
        <Text style={s.emoji}>🏠</Text>
        <Text style={s.title}>Tu hogar</Text>
        <Text style={s.subtitle}>
          Podés crear un hogar nuevo o unirte a uno existente con un código de invitación
        </Text>

        <TouchableOpacity style={s.optionCard} onPress={() => setMode('create')}>
          <Text style={s.optionEmoji}>✨</Text>
          <View style={s.optionText}>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Crear nuevo hogar
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Soy el primero de mi familia en usar Fiaka
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={s.optionCard} onPress={() => setMode('join')}>
          <Text style={s.optionEmoji}>🔗</Text>
          <View style={s.optionText}>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Unirme con código
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Tengo un código de invitación de mi familia
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={s.skipButton} onPress={onNext}>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
            Hacerlo más tarde
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.backButton} onPress={onBack}>
          <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (mode === 'create') {
    return (
      <View style={s.container}>
        <Text style={s.emoji}>✨</Text>
        <Text style={s.title}>Crear hogar</Text>
        <TextInput
          style={s.input}
          placeholder="Nombre del hogar (ej: Familia García)"
          placeholderTextColor={colors.textTertiary}
          value={householdName}
          onChangeText={setHouseholdName}
          autoFocus
        />
        <TouchableOpacity style={s.button} onPress={handleCreate} disabled={isLoading}>
          {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Crear</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={s.backButton} onPress={() => setMode('choose')}>
          <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Text style={s.emoji}>🔗</Text>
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
      />
      <TouchableOpacity style={s.button} onPress={handleJoin} disabled={isLoading}>
        {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Unirme</Text>}
      </TouchableOpacity>
      <TouchableOpacity style={s.backButton} onPress={() => setMode('choose')}>
        <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6], alignItems: 'center', justifyContent: 'center' },
    emoji: { fontSize: 48, marginBottom: Spacing[3] },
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
    optionEmoji: { fontSize: 32 },
    optionText: { flex: 1, gap: 2 },
    input: {
      width: '100%',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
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
    skipButton: { padding: Spacing[3], marginTop: Spacing[3] },
    backButton: { padding: Spacing[3] },
  });
