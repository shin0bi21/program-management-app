import { useCallback, useContext, useEffect, useId, type ComponentType } from 'react';

import { ModalHostContext } from '../modalContext';

/**
 * Opens a fresh dialog with the supplied props and releases it when its caller leaves.
 * @param scope - Optional selection identity that limits the lifetime of the opened dialog.
 * @example openModal(TaskModal, { task, onSaved })
 */
export default function useOpenModal(scope?: string) {
  const host = useContext(ModalHostContext);
  const owner = useId();
  const dismissOwned = host?.dismissOwned;

  useEffect(() => () => dismissOwned?.(owner), [dismissOwned, owner, scope]);

  return useCallback(<Props extends object>(component: ComponentType<Props>, props: NoInfer<Props>) => {
    if (!host) throw new Error('Opening a modal requires ModalProvider.');

    host.open(owner, component, props);
  }, [host, owner]);
}
