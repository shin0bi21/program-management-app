import type { ReactNode } from 'react';

export interface FloatingSelectOption {
  id: string;
  label: string;
  className?: string;
}

export interface FloatingSelectOptionAction {
  label: string;
  icon?: ReactNode;
  variant?: 'default' | 'danger';
  onSelect: () => void;
}
