import { useSyncExternalStore, type ReactNode } from 'react';
import ReLoginModal from './components/ReLoginModal/ReLoginModal';
import { reAuthCoordinator } from './reAuthCoordinator';

/**
 * Renders the app and shows the re-login modal while the shared coordinator is prompting.
 * @example <ReAuthProvider><App /></ReAuthProvider>
 */
export function ReAuthProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    reAuthCoordinator.subscribe,
    reAuthCoordinator.getSnapshot,
    reAuthCoordinator.getSnapshot,
  );

  return (
    <>
      {children}
      {snapshot.status === 'prompting' && (
        <ReLoginModal
          isOpen
          onReAuthenticated={reAuthCoordinator.resolveReAuth}
        />
      )}
    </>
  );
}
