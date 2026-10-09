import { create } from 'zustand';

type ToastType = 'success' | 'error' | 'info';
type ToastAction = { label: string; onPress: () => void };

type ToastState = {
  visible: boolean;
  message: string;
  type: ToastType;
  action: ToastAction | null;
  show: (message: string, type?: ToastType, action?: ToastAction) => void;
  hide: () => void;
};

export const useToastStore = create<ToastState>((set) => ({
  visible: false,
  message: '',
  type: 'success',
  action: null,

  show: (message, type = 'success', action) => set({ visible: true, message, type, action: action ?? null }),
  hide: () => set({ visible: false, action: null }),
}));
