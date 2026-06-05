import { create } from 'zustand';

type SyncStore = {
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncError: string | null;
  setIsSyncing: (v: boolean) => void;
  setLastSyncedAt: (d: Date | null) => void;
  setSyncError: (e: string | null) => void;
};

export const useSyncStore = create<SyncStore>((set) => ({
  isSyncing: false,
  lastSyncedAt: null,
  syncError: null,
  setIsSyncing: (isSyncing) => set({ isSyncing }),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  setSyncError: (syncError) => set({ syncError }),
}));
