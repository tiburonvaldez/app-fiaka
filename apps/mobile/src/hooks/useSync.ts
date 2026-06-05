import { useCallback, useEffect, useRef } from 'react';

import { SyncService } from '@/src/services/sync.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useSyncStore } from '@/src/stores/sync.store';

export function useSync() {
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const { isSyncing, lastSyncedAt, syncError, setIsSyncing, setLastSyncedAt, setSyncError } =
    useSyncStore();
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const sync = useCallback(async () => {
    if (!user || isSyncing) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      await SyncService.sync(user.id, currentHousehold?.id ?? null);
      const time = await SyncService.getLastSyncTime();
      if (isMounted.current) {
        setLastSyncedAt(time);
        setIsSyncing(false);
      }
    } catch (err) {
      if (isMounted.current) {
        setSyncError(err instanceof Error ? err.message : 'Error de sincronización');
        setIsSyncing(false);
      }
    }
  }, [user, currentHousehold, isSyncing, setIsSyncing, setLastSyncedAt, setSyncError]);

  // Load last sync time on mount
  useEffect(() => {
    SyncService.getLastSyncTime().then((time) => {
      if (isMounted.current) setLastSyncedAt(time);
    });
  }, [setLastSyncedAt]);

  // Auto-sync when user logs in
  useEffect(() => {
    if (user) sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  return { isSyncing, lastSyncedAt, syncError, sync };
}
