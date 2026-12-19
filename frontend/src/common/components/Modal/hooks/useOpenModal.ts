import { useCallback, useContext, useEffect, useId, type ComponentType } from 'react';

import { ModalHostContext, ModalInstanceContext } from '../modalContext';

interface OpenModalOptions {
  /** Replaces the current dialog and retains its original caller and focus target. */
  replaceCurrent?: boolean;
}

/**
 * Opens a fresh dialog with the supplied props and releases it when its caller leaves.
 * @param scope - Optional selection identity that limits the lifetime of the opened dialog.
 * @example openModal(TaskModal, { task, onSave })
 */
export default function useOpenModal(scope?: string) {
  const host = useContext(ModalHostContext);
  const instance = useContext(ModalInstanceContext);
  const instanceKey = instance?.key;
  const owner = useId();
  const dismissOwned = host?.dismissOwned;

  useEffect(() => () => dismissOwned?.(owner), [dismissOwned, owner, scope]);

  return useCallback(<Props extends object>(component: ComponentType<Props>, props: NoInfer<Props>, options?: OpenModalOptions) => {
    if (!host) throw new Error('Opening a modal requires ModalProvider.');
    if (options?.replaceCurrent && instanceKey === undefined) throw new Error('Replacing a modal requires an active modal.');

    host.open(owner, component, props, options?.replaceCurrent ? instanceKey : undefined);
  }, [host, instanceKey, owner]);
}
