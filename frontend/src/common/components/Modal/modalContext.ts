import { createContext, type ComponentType } from 'react';

interface ModalHost {
  open: <Props extends object>(owner: string, component: ComponentType<Props>, props: NoInfer<Props>) => void;
  dismissOwned: (owner: string) => void;
}

interface ModalInstance {
  dismiss: () => void;
  opener: HTMLElement | null;
  suspended: boolean;
}

export const ModalHostContext = createContext<ModalHost | null>(null);
export const ModalInstanceContext = createContext<ModalInstance | null>(null);
