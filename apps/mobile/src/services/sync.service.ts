import AsyncStorage from '@react-native-async-storage/async-storage';
import { synchronize } from '@nozbe/watermelondb/sync';

import { supabase } from '@/src/services/supabase';
import { database } from '@/src/db';

const LAST_SYNC_KEY = 'fiaka_last_sync_at';

type SupabaseTx = {
  id: string;
  user_id: string;
  household_id: string | null;
  tipo: string;
  monto: number;
  moneda: string;
  categoria_id: string | null;
  payment_method_id: string | null;
  descripcion: string | null;
  nota: string | null;
  fecha: string;
  es_recurrente: boolean;
  es_compartida: boolean;
  deleted_at: string | null;
  updated_at: string;
  created_at: string;
  categories: { nombre: string; icono: string; color: string } | null;
};

type SupabaseCategory = {
  id: string;
  nombre: string;
  icono: string;
  color: string;
  tipo: string;
  scope: string;
  household_id: string | null;
  user_id: string | null;
  es_sistema: boolean;
  archivada: boolean;
};

type SupabasePaymentMethod = {
  id: string;
  nombre: string;
  tipo: string;
  user_id: string;
};

function mapTx(tx: SupabaseTx): Record<string, unknown> {
  return {
    id: tx.id,
    user_id: tx.user_id,
    household_id: tx.household_id ?? null,
    tipo: tx.tipo,
    monto: tx.monto,
    moneda: tx.moneda,
    categoria_id: tx.categoria_id ?? null,
    payment_method_id: tx.payment_method_id ?? null,
    descripcion: tx.descripcion ?? null,
    nota: tx.nota ?? null,
    fecha: tx.fecha,
    es_recurrente: tx.es_recurrente ?? false,
    es_compartida: tx.es_compartida ?? false,
    deleted_at: tx.deleted_at ?? null,
    server_updated_at: tx.updated_at,
    categoria_nombre: tx.categories?.nombre ?? null,
    categoria_icono: tx.categories?.icono ?? null,
    categoria_color: tx.categories?.color ?? null,
  };
}

function mapCategory(c: SupabaseCategory): Record<string, unknown> {
  return {
    id: c.id,
    nombre: c.nombre,
    icono: c.icono,
    color: c.color,
    tipo: c.tipo,
    scope: c.scope,
    household_id: c.household_id ?? null,
    user_id: c.user_id ?? null,
    es_sistema: c.es_sistema,
    archivada: c.archivada,
  };
}

function mapPaymentMethod(pm: SupabasePaymentMethod): Record<string, unknown> {
  return { id: pm.id, nombre: pm.nombre, tipo: pm.tipo, user_id: pm.user_id };
}

async function pullChanges(
  userId: string,
  householdId: string | null,
  lastPulledAt: number | null,
) {
  const since = lastPulledAt
    ? new Date(lastPulledAt).toISOString()
    : '2020-01-01T00:00:00.000Z';

  const serverTimestamp = Date.now();

  // Transactions — fetch personal + shared household ones
  let txQuery = supabase
    .from('transactions')
    .select('*, categories(nombre, icono, color)')
    .gte('updated_at', since);

  if (householdId) {
    txQuery = txQuery.or(`user_id.eq.${userId},household_id.eq.${householdId}`);
  } else {
    txQuery = txQuery.eq('user_id', userId);
  }

  const { data: txData, error: txError } = await txQuery;
  if (txError) throw txError;

  const txUpdated: Record<string, unknown>[] = [];
  const txDeleted: string[] = [];

  for (const tx of txData ?? []) {
    if (tx.deleted_at) {
      txDeleted.push(tx.id);
    } else {
      txUpdated.push(mapTx(tx as SupabaseTx));
    }
  }

  // Categories — only on first sync (they rarely change)
  let catUpdated: Record<string, unknown>[] = [];
  if (!lastPulledAt) {
    let catQuery = supabase
      .from('categories')
      .select('*')
      .eq('archivada', false);

    if (householdId) {
      catQuery = catQuery.or(
        `es_sistema.eq.true,user_id.eq.${userId},household_id.eq.${householdId}`,
      );
    } else {
      catQuery = catQuery.or(`es_sistema.eq.true,user_id.eq.${userId}`);
    }

    const { data: catData } = await catQuery;
    catUpdated = (catData ?? []).map((c) => mapCategory(c as SupabaseCategory));
  }

  // Payment methods — only on first sync
  let pmUpdated: Record<string, unknown>[] = [];
  if (!lastPulledAt) {
    const { data: pmData } = await supabase
      .from('payment_methods')
      .select('*')
      .eq('user_id', userId);
    pmUpdated = (pmData ?? []).map((pm) =>
      mapPaymentMethod(pm as SupabasePaymentMethod),
    );
  }

  return {
    changes: {
      transactions: { created: [], updated: txUpdated, deleted: txDeleted },
      categories: { created: [], updated: catUpdated, deleted: [] },
      payment_methods: { created: [], updated: pmUpdated, deleted: [] },
    },
    timestamp: serverTimestamp,
  };
}

export const SyncService = {
  async sync(userId: string, householdId: string | null = null): Promise<void> {
    await synchronize({
      database,
      pullChanges: ({ lastPulledAt }) =>
        pullChanges(userId, householdId, lastPulledAt ?? null),
      pushChanges: async () => {
        // Writes go directly to Supabase — no local-only changes to push yet.
      },
      migrationsEnabledAtVersion: 1,
    });
    await AsyncStorage.setItem(LAST_SYNC_KEY, Date.now().toString());
  },

  async getLastSyncTime(): Promise<Date | null> {
    const saved = await AsyncStorage.getItem(LAST_SYNC_KEY);
    return saved ? new Date(parseInt(saved, 10)) : null;
  },
};
