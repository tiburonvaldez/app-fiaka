import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CreateCategorySchema, type Category } from '@fiaka/shared';

import { CategoryService } from '@/src/services/category.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { Spinner } from '@/src/components/ui/Spinner';
import { notifyError } from '@/src/utils/notify';

// Colores por defecto para categorías creadas al paso (se pueden cambiar
// después en Categorías). Tonos de la paleta Editorial, no saturados.
const QUICK_COLORS = ['#1F5B3A', '#7A5218', '#2E5C8A', '#8C1D2C', '#5C6B73', '#6B3FA0', '#1F7A5A', '#A8572B'];

type Props = {
  tipo: 'ingreso' | 'egreso';
  /** Se llama con la categoría recién creada (para agregarla y elegirla). */
  onCreated: (cat: Category) => void;
};

/**
 * "+ Nueva" dentro de una grilla de chips de categoría: se despliega un campo
 * para el nombre y se crea ahí mismo, sin salir de la ventana (presupuestos,
 * etc.). Va como último hijo de un contenedor flexWrap: el formulario ocupa
 * su propio renglón.
 */
export function QuickCategoryCreate({ tipo, onCreated }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState('');
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!user) return;
    const parsed = CreateCategorySchema.safeParse({
      nombre: nombre.trim(),
      color: QUICK_COLORS[Math.floor(Math.random() * QUICK_COLORS.length)],
      icono: 'pricetag-outline',
      tipo,
      scope: 'personal',
    });
    if (!parsed.success) {
      notifyError(parsed.error.issues[0]?.message ?? 'Revisá el nombre');
      return;
    }
    setSaving(true);
    try {
      const cat = await CategoryService.create(parsed.data, user.id);
      onCreated(cat);
      setNombre('');
      setOpen(false);
    } catch {
      notifyError('No se pudo crear la categoría');
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.chip, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        <Ionicons name="add" size={14} color={colors.textTertiary} />
        <Text style={[s.chipLabel, { color: colors.textTertiary }]}>Nueva</Text>
      </Pressable>
    );
  }

  return (
    <View style={[s.form, { borderColor: colors.primary, backgroundColor: colors.background }]}>
      <TextInput
        value={nombre}
        onChangeText={setNombre}
        placeholder="Nombre de la categoría"
        placeholderTextColor={colors.textTertiary}
        style={[s.input, { color: colors.textPrimary }]}
        autoFocus
        maxLength={100}
        returnKeyType="done"
        onSubmitEditing={create}
        onBlur={() => {}}
      />
      <Pressable onPress={() => { setOpen(false); setNombre(''); }} hitSlop={8} accessibilityLabel="Cancelar">
        <Ionicons name="close" size={18} color={colors.textTertiary} />
      </Pressable>
      <Pressable
        onPress={create}
        disabled={saving || !nombre.trim()}
        style={({ pressed }) => [s.createBtn, { backgroundColor: colors.primary }, (saving || !nombre.trim()) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
      >
        {saving ? <Spinner color="#FFFFFF" /> : <Text style={s.createLabel}>Crear</Text>}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 4, borderWidth: 0.5, borderStyle: 'dashed' },
  chipLabel: { fontSize: 13, fontFamily: FontFamily.medium },
  form: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 4, paddingLeft: 12, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, fontSize: 15, fontFamily: FontFamily.regular, paddingVertical: 6 },
  createBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 4, minWidth: 64, alignItems: 'center' },
  createLabel: { color: '#FFFFFF', fontSize: 14, fontFamily: FontFamily.semiBold },
});
