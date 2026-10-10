import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { UserService } from '@/src/services/user.service';
import { FontFamily } from '@/src/theme';

type Props = {
  /** users.avatar_url: ruta dentro del bucket privado `avatars` (no una URL). */
  path: string | null | undefined;
  /** Nombre para la inicial cuando no hay foto. */
  name: string | null | undefined;
  size: number;
  radius?: number;
  /** Fondo y color de la inicial cuando no hay foto. */
  bg: string;
  letterColor: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Foto de perfil con URL firmada (nunca URLs directas, ver CLAUDE.md) o, si no
 * hay foto o falla la carga, la inicial del nombre como hasta ahora.
 */
export function UserAvatar({ path, name, size, radius = 6, bg, letterColor, style }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (!path) { setUrl(null); return; }
    UserService.getAvatarUrl(path)
      .then((u) => { if (alive) setUrl(u); })
      .catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [path]);

  const box = { width: size, height: size, borderRadius: radius };
  const letter = (name ?? '').trim().charAt(0).toUpperCase() || '?';

  return (
    <View style={[s.box, box, { backgroundColor: bg }, style]}>
      {url && !failed ? (
        <Image source={{ uri: url }} style={box} onError={() => setFailed(true)} />
      ) : (
        <Text style={[s.letter, { color: letterColor, fontSize: Math.round(size * 0.42) }]}>{letter}</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { fontFamily: FontFamily.bold },
});
