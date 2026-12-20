import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReAuthProvider } from './ReAuthProvider';
import { reAuthCoordinator } from './reAuthCoordinator';

vi.mock('./components/ReLoginModal/ReLoginModal', () => ({
  default: ({ onReAuthenticated }: ComponentProps<typeof import('./components/ReLoginModal/ReLoginModal').default>) => <button onClick={onReAuthenticated}>Complete re-auth</button>,
}));

describe('ReAuthProvider', () => {
  it('shows the re-login UI and resolves the shared workflow', async () => {
    render(
      <ReAuthProvider>
        <p>Protected page</p>
      </ReAuthProvider>,
    );

    expect(screen.queryByRole('button', { name: 'Complete re-auth' })).not.toBeInTheDocument();
    let pending!: Promise<void>;
    act(() => {
      pending = reAuthCoordinator.requestReAuth();
    });

    expect(screen.getByText('Protected page')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Complete re-auth' }));

    await expect(pending).resolves.toBeUndefined();
    expect(reAuthCoordinator.getSnapshot().status).toBe('idle');
    expect(screen.queryByRole('button', { name: 'Complete re-auth' })).not.toBeInTheDocument();
    expect(screen.getByText('Protected page')).toBeInTheDocument();
  });
});
