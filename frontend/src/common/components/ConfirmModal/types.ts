import type { ReactNode } from 'react';
import type { ModalAction } from '../Modal/submitStatus';

export interface ConfirmAction {
  title: string;
  message: ReactNode;
  confirmVariant?: 'primary' | 'danger';
  action?: ModalAction;
  successMessage?: string;
  onConfirm: () => Promise<void>;
}
