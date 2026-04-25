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

import * as ImagePicker from 'expo-image-picker';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = { onNext: () => void };

export default function OnboardingStep1({ onNext }: Props) {
  const { colors } = useTheme();
  const { user, setUser } = useAuthStore();
  const [nombre, setNombre] = useState(user?.nombre ?? '');
  const [isLoading, setIsLoading] = useState(false);

  async function handlePickAvatar() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0] && user) {
      try {
        const asset = result.assets[0];
        if (!asset.base64) return;
        const updated = await UserService.uploadAvatar(user.id, asset.uri, asset.base64);
        setUser(updated as Parameters<typeof setUser>[0]);
      } catch {
        Alert.alert('Error', 'No se pudo subir la foto');
      }
    }
  }

  async function handleContinue() {
    if (!nombre.trim()) {
      Alert.alert('Error', 'Ingresá tu nombre');
      return;
    }

    if (!user) return;

    setIsLoading(true);
    try {
      const updated = await UserService.updateProfile(user.id, {
        nombre: nombre.trim(),
        moneda_preferida: user.moneda_preferida,
        biometrico_activo: user.biometrico_activo,
        notificaciones_config: user.notificaciones_config,
      });
      setUser(updated as Parameters<typeof setUser>[0]);
      onNext();
    } catch {
      Alert.alert('Error', 'No se pudo guardar el perfil');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Text style={s.emoji}>👋</Text>
      <Text style={s.title}>¡Bienvenido a Fiaka!</Text>
      <Text style={s.subtitle}>Contanos un poco sobre vos para personalizar tu experiencia</Text>

      <TouchableOpacity style={s.avatarContainer} onPress={handlePickAvatar}>
        <View style={[s.avatarPlaceholder, { backgroundColor: colors.primaryLight }]}>
          <Text style={s.avatarEmoji}>📷</Text>
          <Text style={[Typography.label, { color: colors.primary }]}>Agregar foto</Text>
        </View>
      </TouchableOpacity>

      <TextInput
        style={s.input}
        placeholder="¿Cómo te llamás?"
        placeholderTextColor={colors.textTertiary}
        value={nombre}
        onChangeText={setNombre}
        autoCapitalize="words"
        autoFocus
      />

      <TouchableOpacity style={s.button} onPress={handleContinue} disabled={isLoading}>
        {isLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={s.buttonText}>Continuar</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6], alignItems: 'center', justifyContent: 'center' },
    emoji: { fontSize: 48, marginBottom: Spacing[3] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[8] },
    avatarContainer: { marginBottom: Spacing[6] },
    avatarPlaceholder: {
      width: 100,
      height: 100,
      borderRadius: 50,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    avatarEmoji: { fontSize: 28 },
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
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
  });
