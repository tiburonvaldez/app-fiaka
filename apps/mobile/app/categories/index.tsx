import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  Easing,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CATEGORY_ICONS, DEFAULT_CATEGORY_ICON, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';
import type { Category, CategoryType } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { IconPicker } from '@/src/components/ui/IconPicker';
import { ColorPicker, COLOR_LIST } from '@/src/components/ui/ColorPicker';
import { CategoryService } from '@/src/services/category.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHaptics } from '@/src/hooks/useHaptics';
import { useToastStore } from '@/src/stores/toast.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { BackLabel } from '@/src/components/ui/BackLabel';
import { Toast } from '@/src/components/ui/Toast';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';

// ─── Types ───────────────────────────────────────────────────────────────────

type FilterTab = 'egreso' | 'ingreso' | 'todos';

type CatEntry = {
  cat: Category;
  subcategories: Category[];
};

// ─── Category row ─────────────────────────────────────────────────────────────

function CategoryRow({
  entry,
  expanded,
  colors,
  onToggle,
  onEdit,
  onDelete,
  onAddSub,
  onEditSub,
  onDeleteSub,
}: {
  entry: CatEntry;
  expanded: boolean;
  colors: ReturnType<typeof useTheme>['colors'];
  onToggle: () => void;
  onEdit: (cat: Category) => void;
  onDelete: (cat: Category) => void;
  onAddSub: (parentId: string) => void;
  onEditSub: (cat: Category) => void;
  onDeleteSub: (cat: Category) => void;
}) {
  const { cat, subcategories } = entry;
  const chevronRot = useSharedValue(expanded ? 90 : 0);

  useEffect(() => {
    // Giro suave sin rebote (el resorte anterior se pasaba de largo y rebotaba).
    chevronRot.value = withTiming(expanded ? 90 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [expanded]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRot.value}deg` }],
  }));

  // Expand content fade
  const subOpacity = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    subOpacity.value = withTiming(expanded ? 1 : 0, { duration: 200 });
  }, [expanded]);
  const subStyle = useAnimatedStyle(() => ({ opacity: subOpacity.value }));

  const s = useMemo(() => styles(colors), [colors]);

  return (
    <View style={[s.catCard, { backgroundColor: colors.surface }]}>
      {/* Main row */}
      <Pressable
        style={({ pressed }) => [s.catRow, pressed && { opacity: 0.75 }]}
        onPress={onToggle}
      >
        {/* Icon bubble */}
        <View style={[s.iconBubble, { backgroundColor: cat.color + '22' }]}>
          <Ionicons name={resolveCategoryIcon(cat.icono)} size={22} color={iconContrastColor(cat.color)} />
        </View>

        {/* Name + badge */}
        <View style={s.catInfo}>
          <Text style={[s.catName, { color: colors.textPrimary }]} numberOfLines={1}>
            {cat.nombre}
          </Text>
          {subcategories.length > 0 && (
            <Text style={[s.catSubCount, { color: colors.textTertiary }]}>
              {subcategories.length} subcategoría{subcategories.length > 1 ? 's' : ''}
            </Text>
          )}
        </View>

        {/* Actions */}
        <View style={s.catActions}>
          {cat.es_sistema ? (
            <View style={[s.badge, { backgroundColor: colors.surfaceElevated }]}>
              <Text style={[s.badgeText, { color: colors.textTertiary }]}>Sistema</Text>
            </View>
          ) : (
            <>
              <Pressable
                style={({ pressed }) => [s.actionBtn, pressed && { opacity: 0.6 }]}
                onPress={() => onEdit(cat)}
                hitSlop={8}
              >
                <Ionicons name="pencil-outline" size={15} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                style={({ pressed }) => [s.actionBtn, pressed && { opacity: 0.6 }]}
                onPress={() => onDelete(cat)}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={15} color={colors.textSecondary} />
              </Pressable>
            </>
          )}
          <Animated.Text style={[s.chevron, { color: colors.textTertiary }, chevronStyle]}>
            ›
          </Animated.Text>
        </View>
      </Pressable>

      {/* Subcategories (shown when expanded) */}
      {expanded && (
        <Animated.View style={[s.subSection, subStyle]}>
          <View style={[s.subDivider, { backgroundColor: colors.border }]} />

          {subcategories.map((sub) => (
            <View key={sub.id} style={s.subRow}>
              <View style={[s.iconBubbleSm, { backgroundColor: sub.color + '22' }]}>
                <Ionicons name={resolveCategoryIcon(sub.icono)} size={17} color={iconContrastColor(sub.color)} />
              </View>
              <Text style={[s.subName, { color: colors.textPrimary }]} numberOfLines={1}>
                {sub.nombre}
              </Text>
              <View style={s.catActions}>
                <Pressable
                  style={({ pressed }) => [s.actionBtn, pressed && { opacity: 0.6 }]}
                  onPress={() => onEditSub(sub)}
                  hitSlop={8}
                >
                  <Ionicons name="pencil-outline" size={13} color={colors.textSecondary} />
                </Pressable>
                <Pressable
                  style={({ pressed }) => [s.actionBtn, pressed && { opacity: 0.6 }]}
                  onPress={() => onDeleteSub(sub)}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={13} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>
          ))}

          {/* Add subcategory button */}
          <Pressable
            style={({ pressed }) => [
              s.addSubBtn,
              { borderColor: cat.color + '55' },
              pressed && { opacity: 0.6 },
            ]}
            onPress={() => onAddSub(cat.id)}
          >
            <Text style={[s.addSubIcon, { color: cat.color }]}>+</Text>
            <Text style={[s.addSubText, { color: cat.color }]}>Agregar subcategoría</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

// ─── Add / Edit Modal ─────────────────────────────────────────────────────────

type ModalMode = 'add-cat' | 'edit-cat' | 'add-sub' | 'edit-sub';

function CategoryModal({
  visible,
  mode,
  initial,
  parentColor,
  userId,
  onSave,
  onClose,
}: {
  visible: boolean;
  mode: ModalMode;
  initial: Partial<{ nombre: string; color: string; icono: string; tipo: CategoryType }>;
  parentColor?: string;
  userId: string;
  onSave: (data: { nombre: string; color: string; icono: string; tipo: CategoryType }) => Promise<void>;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [nombre, setNombre] = useState(initial.nombre ?? '');
  const [color, setColor] = useState(initial.color ?? COLOR_LIST[9] ?? '#3b82f6');
  const [icono, setIcono] = useState(initial.icono ? resolveCategoryIcon(initial.icono) : DEFAULT_CATEGORY_ICON);
  const [tipo, setTipo] = useState<CategoryType>(initial.tipo ?? 'egreso');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<TextInput>(null);

  // Sync when modal opens with new initial data
  useEffect(() => {
    if (visible) {
      setNombre(initial.nombre ?? '');
      setColor(initial.color ?? COLOR_LIST[9] ?? '#3b82f6');
      setIcono(initial.icono ? resolveCategoryIcon(initial.icono) : DEFAULT_CATEGORY_ICON);
      setTipo(initial.tipo ?? 'egreso');
    }
  }, [visible]);

  const isSub = mode === 'add-sub' || mode === 'edit-sub';
  const isEdit = mode === 'edit-cat' || mode === 'edit-sub';

  const title = {
    'add-cat': 'Nueva categoría',
    'edit-cat': 'Editar categoría',
    'add-sub': 'Nueva subcategoría',
    'edit-sub': 'Editar subcategoría',
  }[mode];

  async function handleSave() {
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      await onSave({ nombre: nombre.trim(), color, icono, tipo });
    } finally {
      setSaving(false);
    }
  }

  const previewColor = isSub ? (parentColor ?? color) : color;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardPaddingView style={[mStyles.root, { backgroundColor: colors.background }]}>
        {/* Header */}
        <View style={[mStyles.header, { borderBottomColor: colors.border }]}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={[mStyles.headerBtn, { color: colors.textSecondary }]}>Cancelar</Text>
          </Pressable>
          <Text style={[mStyles.headerTitle, { color: colors.textPrimary }]}>{title}</Text>
          <Pressable onPress={handleSave} disabled={!nombre.trim() || saving} hitSlop={8}>
            {saving ? (
              <Spinner color={colors.primary} />
            ) : (
              <Text
                style={[
                  mStyles.headerBtn,
                  { color: nombre.trim() ? colors.primary : colors.textTertiary },
                ]}
              >
                Guardar
              </Text>
            )}
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={mStyles.content} keyboardShouldPersistTaps="handled">
          {/* Preview */}
          <View style={[mStyles.preview, { backgroundColor: previewColor + '18', borderColor: previewColor }]}>
            <View style={[mStyles.previewBubble, { backgroundColor: previewColor + '30' }]}>
              <Ionicons name={resolveCategoryIcon(icono)} size={34} color={iconContrastColor(previewColor)} />
            </View>
            <Text style={[mStyles.previewName, { color: previewColor }]} numberOfLines={1}>
              {nombre.trim() || (isSub ? 'Nombre de subcategoría' : 'Nombre de categoría')}
            </Text>
            {isSub && (
              <Text style={[mStyles.previewSub, { color: colors.textTertiary }]}>Subcategoría</Text>
            )}
          </View>

          {/* Name */}
          <View>
            <Text style={[mStyles.label, { color: colors.textTertiary }]}>NOMBRE</Text>
            <TextInput
              ref={inputRef}
              style={[mStyles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder={isSub ? 'Ej: Alquiler, Supermercado...' : 'Ej: Transporte, Salud...'}
              placeholderTextColor={colors.textTertiary}
              value={nombre}
              onChangeText={(t) => setNombre(t.slice(0, 30))}
              maxLength={30}
              autoFocus
              onBlur={() => {}}
            />
            <Text style={[mStyles.charCount, { color: colors.textTertiary }]}>
              {nombre.length}/30
            </Text>
          </View>

          {/* Tipo (only for top-level categories) */}
          {!isSub && (
            <View>
              <Text style={[mStyles.label, { color: colors.textTertiary }]}>TIPO</Text>
              <View style={mStyles.tipoRow}>
                {([
                  { value: 'egreso', label: 'Egreso', icon: 'arrow-down' },
                  { value: 'ingreso', label: 'Ingreso', icon: 'arrow-up' },
                  { value: 'ambos', label: 'Ambos', icon: 'swap-vertical' },
                ] as { value: CategoryType; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[]).map((t) => (
                  <Pressable
                    key={t.value}
                    style={[
                      mStyles.tipoBtn,
                      { backgroundColor: colors.surfaceElevated },
                      tipo === t.value && { backgroundColor: colors.primary },
                    ]}
                    onPress={() => setTipo(t.value)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name={t.icon} size={14} color={tipo === t.value ? '#fff' : colors.textSecondary} />
                      <Text style={[mStyles.tipoBtnLabel, { color: tipo === t.value ? '#fff' : colors.textSecondary }]}>
                        {t.label}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Icon picker */}
          <View>
            <Text style={[mStyles.label, { color: colors.textTertiary }]}>ÍCONO</Text>
            <IconPicker selected={icono} onSelect={setIcono} />
          </View>

          {/* Color picker */}
          <View>
            <Text style={[mStyles.label, { color: colors.textTertiary }]}>COLOR</Text>
            <ColorPicker selected={color} onSelect={setColor} />
          </View>
        </ScrollView>
      </KeyboardPaddingView>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const haptics = useHaptics();
  const showToast = useToastStore(s => s.show);

  const [entries, setEntries] = useState<CatEntry[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<FilterTab>('egreso');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<{ cat: Category; isSub: boolean } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('add-cat');
  const [modalInitial, setModalInitial] = useState<Partial<{ nombre: string; color: string; icono: string; tipo: CategoryType }>>({});
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [addingSubParentId, setAddingSubParentId] = useState<string | null>(null);
  const [addingSubParentColor, setAddingSubParentColor] = useState<string | undefined>();

  // ── Data ──────────────────────────────────────────────────────────────────

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const tipo: CategoryType | undefined =
        filter === 'todos' ? undefined : filter;
      const { topLevel, subsByParent } = await CategoryService.getAllWithSubcategories(user.id, tipo);
      setEntries(
        topLevel.map(cat => ({
          cat,
          subcategories: subsByParent.get(cat.id) ?? [],
        })),
      );
    } catch {
      showToast('No se pudieron cargar las categorías', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, filter]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── Expand/collapse ───────────────────────────────────────────────────────

  function toggleExpand(catId: string) {
    haptics.light();
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  }

  // ── Open modals ───────────────────────────────────────────────────────────

  function openAddCategory() {
    haptics.light();
    setModalMode('add-cat');
    setModalInitial({ tipo: filter === 'todos' ? 'egreso' : filter });
    setEditingCat(null);
    setAddingSubParentId(null);
    setAddingSubParentColor(undefined);
    setModalVisible(true);
  }

  function openEditCategory(cat: Category) {
    haptics.light();
    setModalMode('edit-cat');
    setModalInitial({ nombre: cat.nombre, color: cat.color, icono: cat.icono, tipo: cat.tipo });
    setEditingCat(cat);
    setAddingSubParentId(null);
    setAddingSubParentColor(undefined);
    setModalVisible(true);
  }

  function openAddSubcategory(parentId: string) {
    haptics.light();
    const parent = entries.find(e => e.cat.id === parentId);
    setModalMode('add-sub');
    setModalInitial({ tipo: parent?.cat.tipo ?? 'egreso' });
    setEditingCat(null);
    setAddingSubParentId(parentId);
    setAddingSubParentColor(parent?.cat.color);
    setModalVisible(true);
  }

  function openEditSubcategory(sub: Category) {
    haptics.light();
    const parent = entries.find(e => e.subcategories.some(s => s.id === sub.id));
    setModalMode('edit-sub');
    setModalInitial({ nombre: sub.nombre, color: sub.color, icono: sub.icono, tipo: sub.tipo });
    setEditingCat(sub);
    setAddingSubParentId(null);
    setAddingSubParentColor(parent?.cat.color);
    setModalVisible(true);
  }

  // ── Save ─────────────────────────────────────────────────────────────────

  async function handleSave(data: { nombre: string; color: string; icono: string; tipo: CategoryType }) {
    if (!user) return;

    try {
      if (modalMode === 'add-cat') {
        const newCat = await CategoryService.create(
          { ...data, parent_id: null },
          user.id,
        );
        setEntries(prev => [...prev, { cat: newCat, subcategories: [] }]);
        showToast('Categoría creada', 'success');

      } else if (modalMode === 'edit-cat' && editingCat) {
        if (editingCat.es_sistema) {
          await CategoryService.upsertPreference(user.id, editingCat.id, data);
        } else {
          await CategoryService.update(editingCat.id, data);
        }
        setEntries(prev =>
          prev.map(e =>
            e.cat.id === editingCat.id
              ? { ...e, cat: { ...e.cat, ...data } }
              : e,
          ),
        );
        showToast('Categoría actualizada', 'success');

      } else if (modalMode === 'add-sub' && addingSubParentId) {
        const parent = entries.find(e => e.cat.id === addingSubParentId);
        const newSub = await CategoryService.create(
          { ...data, tipo: parent?.cat.tipo ?? data.tipo, parent_id: addingSubParentId },
          user.id,
        );
        setEntries(prev =>
          prev.map(e =>
            e.cat.id === addingSubParentId
              ? { ...e, subcategories: [...e.subcategories, newSub] }
              : e,
          ),
        );
        // Auto-expand parent after adding sub
        setExpanded(prev => new Set(prev).add(addingSubParentId));
        showToast('Subcategoría creada', 'success');

      } else if (modalMode === 'edit-sub' && editingCat) {
        await CategoryService.update(editingCat.id, data);
        setEntries(prev =>
          prev.map(e => ({
            ...e,
            subcategories: e.subcategories.map(s =>
              s.id === editingCat.id ? { ...s, ...data } : s,
            ),
          })),
        );
        showToast('Subcategoría actualizada', 'success');
      }

      setModalVisible(false);
    } catch {
      showToast('No se pudo guardar', 'error');
    }
  }

  // ── Delete ────────────────────────────────────────────────────────────────

  function confirmDelete(cat: Category, isSub: boolean) {
    haptics.error();
    setDeleteTarget({ cat, isSub });
  }

  async function performDelete() {
    if (!deleteTarget) return;
    const { cat, isSub } = deleteTarget;
    setIsDeleting(true);
    try {
      await CategoryService.delete(cat.id);
      if (isSub) {
        setEntries(prev =>
          prev.map(e => ({
            ...e,
            subcategories: e.subcategories.filter(s => s.id !== cat.id),
          })),
        );
      } else {
        setEntries(prev => prev.filter(e => e.cat.id !== cat.id));
      }
      showToast('Eliminado', 'success');
      setDeleteTarget(null);
    } catch {
      showToast('No se pudo eliminar', 'error');
    } finally {
      setIsDeleting(false);
    }
  }

  // ── Filtered data ─────────────────────────────────────────────────────────

  const filterFn = (cat: Category) =>
    filter === 'todos' || cat.tipo === filter || cat.tipo === 'ambos';

  const systemEntries = entries.filter(e => e.cat.es_sistema && filterFn(e.cat));
  const customEntries = entries.filter(e => !e.cat.es_sistema && filterFn(e.cat));

  const s = styles(colors);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 48, borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={s.headerSide}>
          <BackLabel />
        </Pressable>
        <Text style={[s.headerTitle, { color: colors.textPrimary }]}>Categorías</Text>
        <View style={[s.headerSide, { alignItems: 'flex-end' }]}>
          <Pressable
            style={[s.addFab, { backgroundColor: colors.primary }]}
            onPress={openAddCategory}
            hitSlop={4}
            accessibilityLabel="Nueva categoría"
          >
            <Text style={s.addFabIcon}>+</Text>
          </Pressable>
        </View>
      </View>

      {/* Filter tabs */}
      <View style={[s.tabs, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {([
          { key: 'egreso', label: 'Egresos', icon: 'arrow-down' },
          { key: 'ingreso', label: 'Ingresos', icon: 'arrow-up' },
          { key: 'todos', label: 'Todos', icon: 'swap-vertical' },
        ] as { key: FilterTab; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[]).map(tab => (
          <Pressable
            key={tab.key}
            style={[
              s.tab,
              { backgroundColor: colors.surfaceElevated },
              filter === tab.key && { backgroundColor: colors.primary },
            ]}
            onPress={() => { haptics.light(); setFilter(tab.key); }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name={tab.icon} size={14} color={filter === tab.key ? '#fff' : colors.textSecondary} />
              <Text style={[s.tabLabel, { color: filter === tab.key ? '#fff' : colors.textSecondary }]}>
                {tab.label}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      {/* List */}
      {loading ? (
        <View style={s.center}>
          <ScreenLoader />
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false}>

          {/* System categories */}
          {systemEntries.length > 0 && (
            <>
              <View style={s.sectionHeader}>
                <Text style={[s.sectionLabel, { color: colors.textTertiary }]}>
                  SISTEMA · {systemEntries.length}
                </Text>
                <Text style={[s.sectionHint, { color: colors.textTertiary }]}>
                  Toca para expandir y agregar subcategorías
                </Text>
              </View>
              {systemEntries.map(entry => (
                <CategoryRow
                  key={entry.cat.id}
                  entry={entry}
                  expanded={expanded.has(entry.cat.id)}
                  colors={colors}
                  onToggle={() => toggleExpand(entry.cat.id)}
                  onEdit={openEditCategory}
                  onDelete={(cat) => confirmDelete(cat, false)}
                  onAddSub={openAddSubcategory}
                  onEditSub={openEditSubcategory}
                  onDeleteSub={(sub) => confirmDelete(sub, true)}
                />
              ))}
            </>
          )}

          {/* Custom categories */}
          <View style={s.sectionHeader}>
            <Text style={[s.sectionLabel, { color: colors.textTertiary }]}>
              MIS CATEGORÍAS · {customEntries.length}
            </Text>
          </View>
          {customEntries.length === 0 ? (
            <View style={[s.emptyCard, { backgroundColor: colors.surface }]}>
              <Ionicons name="pricetag-outline" size={36} color={colors.textTertiary} />
              <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>Sin categorías propias</Text>
              <Text style={[s.emptyText, { color: colors.textTertiary }]}>
                Tocá el + para crear tu primera categoría personalizada
              </Text>
            </View>
          ) : (
            customEntries.map(entry => (
              <CategoryRow
                key={entry.cat.id}
                entry={entry}
                expanded={expanded.has(entry.cat.id)}
                colors={colors}
                onToggle={() => toggleExpand(entry.cat.id)}
                onEdit={openEditCategory}
                onDelete={(cat) => confirmDelete(cat, false)}
                onAddSub={openAddSubcategory}
                onEditSub={openEditSubcategory}
                onDeleteSub={(sub) => confirmDelete(sub, true)}
              />
            ))
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Add/Edit Modal */}
      <CategoryModal
        visible={modalVisible}
        mode={modalMode}
        initial={modalInitial}
        parentColor={addingSubParentColor}
        userId={user?.id ?? ''}
        onSave={handleSave}
        onClose={() => setModalVisible(false)}
      />

      <ConfirmDialog
        visible={!!deleteTarget}
        title={`Eliminar ${deleteTarget?.isSub ? 'subcategoría' : 'categoría'}`}
        message={`¿Eliminar "${deleteTarget?.cat.nombre}"?${deleteTarget && !deleteTarget.isSub ? '\n\nTambién se eliminarán sus subcategorías.' : ''}`}
        confirmLabel="Eliminar"
        destructive
        loading={isDeleting}
        onConfirm={performDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 12,
      borderBottomWidth: 1,
    },
    // Mismo ancho a los dos lados → el título queda centrado.
    headerSide: { width: 96 },
    back: { fontSize: 15, fontWeight: '600' },
    headerTitle: { fontSize: 17, fontWeight: '700' },
    addFab: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addFabIcon: { fontSize: 22, color: '#fff', fontWeight: '300', lineHeight: 26, includeFontPadding: false },

    tabs: {
      flexDirection: 'row',
      gap: 8,
      padding: 14,
      borderBottomWidth: 1,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: 10,
    },
    tabLabel: { fontSize: 14, fontWeight: '600' },

    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    listContent: { padding: 16, gap: 8 },

    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 8,
      marginBottom: 4,
    },
    sectionLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
    sectionHint: { fontSize: 12 },

    catCard: {
      borderRadius: 16,
      overflow: 'hidden',
      marginBottom: 4,
    },
    catRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      gap: 10,
    },
    iconBubble: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    iconEmoji: { fontSize: 22 },
    catInfo: { flex: 1, minWidth: 0 },
    catName: { fontSize: 15, fontWeight: '600' },
    catSubCount: { fontSize: 13, marginTop: 1 },
    catActions: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
    badge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
    },
    badgeText: { fontSize: 13, fontWeight: '600' },
    actionBtn: { padding: 5 },
    chevron: { fontSize: 20, fontWeight: '700', marginLeft: 2 },

    subSection: { paddingBottom: 8 },
    subDivider: { height: 1, marginHorizontal: 12, marginBottom: 6 },
    subRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
    },
    iconBubbleSm: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 8,
      flexShrink: 0,
    },
    iconEmojiSm: { fontSize: 17 },
    subName: { flex: 1, fontSize: 14, fontWeight: '500' },

    addSubBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginHorizontal: 12,
      marginTop: 4,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1.5,
      borderStyle: 'dashed',
    },
    addSubIcon: { fontSize: 18, fontWeight: '600' },
    addSubText: { fontSize: 13, fontWeight: '600' },

    emptyCard: {
      alignItems: 'center',
      padding: 32,
      borderRadius: 18,
      gap: 8,
    },
    emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
    emptyText: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  });

const mStyles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  headerBtn: { fontSize: 15, fontWeight: '600' },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  content: { padding: 20, gap: 22, paddingBottom: 60 },
  preview: {
    alignItems: 'center',
    gap: 10,
    padding: 24,
    borderRadius: 20,
    borderWidth: 2,
  },
  previewBubble: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewEmoji: { fontSize: 34 },
  previewName: { fontSize: 17, fontWeight: '700' },
  previewSub: { fontSize: 12, fontWeight: '500' },
  label: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 17,
    fontWeight: '500',
  },
  charCount: { fontSize: 13, textAlign: 'right', marginTop: 4 },
  tipoRow: { flexDirection: 'row', gap: 8 },
  tipoBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  tipoBtnLabel: { fontSize: 13, fontWeight: '600' },
});
