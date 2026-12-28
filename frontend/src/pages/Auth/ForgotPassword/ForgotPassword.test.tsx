import { fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { forgotPassword } from '../../../auth/api/auth.api';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import ForgotPassword from './ForgotPassword';

vi.mock('../../../auth/api/auth.api', () => ({ forgotPassword: vi.fn() }));

/** Enters an email and submits the reset request. @example requestReset('test@example.com') */
function requestReset(email: string) {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.submit(screen.getByRole('button', { name: 'Send reset link' }).closest('form')!);
}

describe('ForgotPassword', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests a reset for the entered email and replaces the form with confirmation', async () => {
    vi.mocked(forgotPassword).mockResolvedValue({ message: 'Reset email sent' });
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>);

    requestReset('test@example.com');

    expect(await screen.findByRole('status')).toHaveTextContent('Password reset email sent');
    expect(forgotPassword).toHaveBeenCalledExactlyOnceWith('test@example.com');
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to login/ })).toHaveAttribute('href', '/login');
  });

  it('keeps the entered email beside the request failure', async () => {
    vi.mocked(forgotPassword).mockRejectedValue(new Error('Email service unavailable'));
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>);

    requestReset('test@example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent('Email service unavailable');
    expect(screen.getByLabelText('Email address')).toHaveValue('test@example.com');
  });
});
