import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Spinner } from '@/src/components/ui/Spinner';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { Toast } from '@/src/components/ui/Toast';

type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { colors } = useTheme();
  const s = styles(colors);
  const confirmColor = destructive ? colors.expense : colors.primary;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.title, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[s.message, { color: colors.textSecondary }]}>{message}</Text>

          <View style={s.actions}>
            <Pressable
              style={({ pressed }) => [s.btn, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
              onPress={onCancel}
              disabled={loading}
            >
              <Text style={[s.btnLabel, { color: colors.textSecondary }]}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [s.btn, { backgroundColor: confirmColor, borderColor: confirmColor }, pressed && { opacity: 0.85 }]}
              onPress={onConfirm}
              disabled={loading}
            >
              {loading ? <Spinner color="#FAF7F2" /> : <Text style={[s.btnLabel, { color: '#FAF7F2' }]}>{confirmLabel}</Text>}
            </Pressable>
          </View>
        </View>
      </View>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(26,26,21,0.5)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
    },
    card: {
      width: '100%',
      maxWidth: 340,
      borderRadius: 12,
      borderWidth: 0.5,
      padding: 20,
      gap: 6,
    },
    title: { fontSize: 16, fontFamily: FontFamily.semiBold },
    message: { fontSize: 13, fontFamily: FontFamily.regular, lineHeight: 19, marginBottom: 14 },
    actions: { flexDirection: 'row', gap: 10 },
    btn: {
      flex: 1,
      paddingVertical: 11,
      borderRadius: 8,
      borderWidth: 0.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnLabel: { fontSize: 14, fontFamily: FontFamily.semiBold },
  });
