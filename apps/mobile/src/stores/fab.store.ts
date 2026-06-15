import { create } from 'zustand';

type FabState = {
  fabOpen: boolean;
  openFab: () => void;
  closeFab: () => void;
};

export const useFabStore = create<FabState>((set) => ({
  fabOpen: false,
  openFab: () => set({ fabOpen: true }),
  closeFab: () => set({ fabOpen: false }),
}));
