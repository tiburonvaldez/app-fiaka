import { Platform } from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { notifyError } from './notify';

/** Elige una foto de la galería (cuadrada en iOS). null si se cancela o falla. */
export async function pickSquarePhoto(): Promise<{ uri: string; mimeType: string } | null> {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      // Sin recorte en Android: ExpoCropImageActivity queda en blanco con edge-to-edge.
      allowsEditing: Platform.OS === 'ios',
      aspect: [1, 1],
      quality: 0.6,
    });
    if (result.canceled || !result.assets[0]) return null;
    const asset = result.assets[0];
    return { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' };
  } catch {
    notifyError('No se pudo abrir la galería');
    return null;
  }
}
