import { createElement, useCallback, useMemo, useRef, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';

import { ModalHostContext, ModalInstanceContext } from './modalContext';

interface ActiveModal {
  key: number;
  owner: string;
  content: ReactElement;
  dismiss: () => void;
  opener: HTMLElement | null;
}

/**
 * Renders the application's active dialogs and removes each instance on dismissal.
 * @example <ModalProvider><Routes /></ModalProvider>
 */
export default function ModalProvider({ children }: { children: ReactNode }) {
  const [activeModals, setActiveModals] = useState<ActiveModal[]>([]);
  const nextKey = useRef(0);

  const open = useCallback(<Props extends object>(owner: string, component: ComponentType<Props>, props: NoInfer<Props>, replaceKey?: number) => {
    const key = ++nextKey.current;
    const content = createElement(component, props);
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dismiss = () => setActiveModals(active => active.filter(modal => modal.key !== key));

    setActiveModals(active => {
      const current = active[active.length - 1];
      if (replaceKey !== undefined) {
        if (current?.key !== replaceKey) return active;

        return [...active.slice(0, -1), { key, owner: current.owner, content, dismiss, opener: current.opener }];
      }

      if (active.some(modal => modal.owner === owner && modal.content.type === component)) return active;
      return [...active, { key, owner, content, dismiss, opener }];
    });
  }, []);

  const dismissOwned = useCallback((owner: string) => {
    setActiveModals(active => {
      const remaining = active.filter(modal => modal.owner !== owner);
      return remaining.length === active.length ? active : remaining;
    });
  }, []);
  const host = useMemo(() => ({ open, dismissOwned }), [open, dismissOwned]);

  return <ModalHostContext.Provider value={host}>
    {children}
    {activeModals.map(({ key, content, dismiss, opener }, index) => (
      <ModalInstanceContext.Provider key={key} value={{ key, dismiss, opener, suspended: index < activeModals.length - 1 }}>
        {content}
      </ModalInstanceContext.Provider>
    ))}
  </ModalHostContext.Provider>;
}
