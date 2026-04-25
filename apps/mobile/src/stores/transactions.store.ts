import { create } from 'zustand';

import type { Transaction } from '@fiaka/shared';

type TransactionsState = {
  personalTransactions: Transaction[];
  householdTransactions: Transaction[];
  isLoading: boolean;
  lastFetched: string | null;
  setPersonalTransactions: (transactions: Transaction[]) => void;
  setHouseholdTransactions: (transactions: Transaction[]) => void;
  addTransaction: (transaction: Transaction, context: 'personal' | 'household') => void;
  updateTransaction: (id: string, transaction: Partial<Transaction>, context: 'personal' | 'household') => void;
  removeTransaction: (id: string, context: 'personal' | 'household') => void;
  setLoading: (loading: boolean) => void;
};

export const useTransactionsStore = create<TransactionsState>((set) => ({
  personalTransactions: [],
  householdTransactions: [],
  isLoading: false,
  lastFetched: null,
  setPersonalTransactions: (personalTransactions) => set({ personalTransactions, lastFetched: new Date().toISOString() }),
  setHouseholdTransactions: (householdTransactions) => set({ householdTransactions }),
  addTransaction: (transaction, context) =>
    set((state) => ({
      personalTransactions:
        context === 'personal'
          ? [transaction, ...state.personalTransactions]
          : state.personalTransactions,
      householdTransactions:
        context === 'household'
          ? [transaction, ...state.householdTransactions]
          : state.householdTransactions,
    })),
  updateTransaction: (id, updated, context) =>
    set((state) => {
      const update = (list: Transaction[]) =>
        list.map((t) => (t.id === id ? { ...t, ...updated } : t));
      return context === 'personal'
        ? { personalTransactions: update(state.personalTransactions) }
        : { householdTransactions: update(state.householdTransactions) };
    }),
  removeTransaction: (id, context) =>
    set((state) => {
      const remove = (list: Transaction[]) => list.filter((t) => t.id !== id);
      return context === 'personal'
        ? { personalTransactions: remove(state.personalTransactions) }
        : { householdTransactions: remove(state.householdTransactions) };
    }),
  setLoading: (isLoading) => set({ isLoading }),
}));
