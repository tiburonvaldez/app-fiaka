import { useToastStore } from '@/src/stores/toast.store';

export function notifyError(message: string) {
  useToastStore.getState().show(message, 'error');
}

export function notifySuccess(message: string) {
  useToastStore.getState().show(message, 'success');
}

export function notifySuccessAction(message: string, actionLabel: string, onPress: () => void) {
  useToastStore.getState().show(message, 'success', { label: actionLabel, onPress });
}

export function notifyInfo(message: string) {
  useToastStore.getState().show(message, 'info');
}
