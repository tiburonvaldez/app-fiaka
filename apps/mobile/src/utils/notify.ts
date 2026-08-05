import { useToastStore } from '@/src/stores/toast.store';

export function notifyError(message: string) {
  useToastStore.getState().show(message, 'error');
}

export function notifySuccess(message: string) {
  useToastStore.getState().show(message, 'success');
}

export function notifyInfo(message: string) {
  useToastStore.getState().show(message, 'info');
}
