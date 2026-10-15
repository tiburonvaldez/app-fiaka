import type { Category, CategoryType } from '@fiaka/shared';

import { supabase } from './supabase';

type CreateCategoryInput = {
  nombre: string;
  color: string;
  icono: string;
  tipo: CategoryType;
  parent_id?: string | null;
};

type UpdateCategoryInput = Partial<{ nombre: string; color: string; icono: string }>;

export const CategoryService = {
  // ── Read ────────────────────────────────────────────────────────────────────

  /** Top-level categories only (parent_id IS NULL) */
  async getForUser(userId: string, tipo?: CategoryType): Promise<Category[]> {
    let query = supabase
      .from('categories')
      .select('*')
      .eq('archivada', false)
      .is('parent_id', null)
      .or(`es_sistema.eq.true,user_id.eq.${userId}`)
      .order('es_sistema', { ascending: false })
      .order('nombre');

    if (tipo && tipo !== 'ambos') {
      query = query.in('tipo', [tipo, 'ambos']);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data as Category[]) ?? [];
  },

  /** All categories with their subcategories in one query */
  async getAllWithSubcategories(
    userId: string,
    tipo?: CategoryType,
  ): Promise<{ topLevel: Category[]; subsByParent: Map<string, Category[]> }> {
    let query = supabase
      .from('categories')
      .select('*')
      .eq('archivada', false)
      // Ahorros bloqueados mientras se rehacen (2026-10-15): no se listan ni se eligen.
      .eq('es_ahorro', false)
      .or(`es_sistema.eq.true,user_id.eq.${userId}`)
      .order('es_sistema', { ascending: false })
      .order('nombre');

    if (tipo && tipo !== 'ambos') {
      query = query.in('tipo', [tipo, 'ambos']);
    }

    const { data, error } = await query;
    if (error) throw error;

    const all = (data as Category[]) ?? [];
    const topLevel = all.filter(c => c.parent_id == null);
    const children = all.filter(c => c.parent_id != null);

    const subsByParent = new Map<string, Category[]>();
    for (const sub of children) {
      if (!sub.parent_id) continue;
      if (!subsByParent.has(sub.parent_id)) subsByParent.set(sub.parent_id, []);
      subsByParent.get(sub.parent_id)!.push(sub);
    }

    return { topLevel, subsByParent };
  },

  /** Subcategories of a specific parent */
  async getSubcategories(parentId: string): Promise<Category[]> {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('parent_id', parentId)
      .eq('archivada', false)
      .eq('es_ahorro', false)
      .order('nombre');

    if (error) throw error;
    return (data as Category[]) ?? [];
  },

  // ── Write ───────────────────────────────────────────────────────────────────

  async create(input: CreateCategoryInput, userId: string): Promise<Category> {
    const { data, error } = await supabase
      .from('categories')
      .insert({
        nombre: input.nombre,
        color: input.color,
        icono: input.icono,
        tipo: input.tipo ?? 'ambos',
        parent_id: input.parent_id ?? null,
        user_id: userId,
        es_sistema: false,
        scope: 'personal',
        archivada: false,
      })
      .select()
      .single();

    if (error) throw error;
    return data as Category;
  },

  /** Update a custom (non-system) category */
  async update(categoryId: string, input: UpdateCategoryInput): Promise<void> {
    const { error } = await supabase
      .from('categories')
      .update(input)
      .eq('id', categoryId)
      .eq('es_sistema', false);

    if (error) throw error;
  },

  /** Upsert personal preference for a system category (customize without mutating) */
  async upsertPreference(
    userId: string,
    categoryId: string,
    input: UpdateCategoryInput,
  ): Promise<void> {
    const { error } = await supabase
      .from('user_category_preferences')
      .upsert(
        {
          user_id: userId,
          category_id: categoryId,
          ...(input.nombre !== undefined && { nombre_personalizado: input.nombre }),
          ...(input.color  !== undefined && { color_personalizado:  input.color  }),
          ...(input.icono  !== undefined && { icono_personalizado:  input.icono  }),
        },
        { onConflict: 'user_id,category_id' },
      );

    if (error) throw error;
  },

  /** Reset all personalizations for a system category */
  async resetPreference(userId: string, categoryId: string): Promise<void> {
    const { error } = await supabase
      .from('user_category_preferences')
      .delete()
      .eq('user_id', userId)
      .eq('category_id', categoryId);

    if (error) throw error;
  },

  /** Hard delete a custom category (and its subcategories via CASCADE) */
  async delete(categoryId: string): Promise<void> {
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId)
      .eq('es_sistema', false);

    if (error) throw error;
  },

  /** Soft-delete (archive) a custom category */
  async archive(categoryId: string): Promise<void> {
    const { error } = await supabase
      .from('categories')
      .update({ archivada: true })
      .eq('id', categoryId);

    if (error) throw error;
  },
};
