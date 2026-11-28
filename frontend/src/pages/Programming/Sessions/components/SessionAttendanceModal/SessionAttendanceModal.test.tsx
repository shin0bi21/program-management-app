import { act, screen } from '@testing-library/react';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProgramSession } from '../../../../../tests/factories/session';
import SessionAttendanceModal from './SessionAttendanceModal';

const api = vi.hoisted(() => ({
  setSessionAttendance: vi.fn(),
  getAttendanceYouth: vi.fn(),
}));

vi.mock('./api/sessionAttendance.api', () => api);

const session = makeProgramSession({
  date: '2026-07-28', startTime: '17:00',
  endTime: '19:30',
});

describe('SessionAttendanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.setSessionAttendance.mockResolvedValue({ roster: [], session });
    api.getAttendanceYouth.mockResolvedValue([]);
  });

  it('checks in an existing youth and locks the pending attendance draft', async () => {
    const user = userEvent.setup();
    let finishSave: (value: unknown[]) => void = () => {};
    api.getAttendanceYouth.mockResolvedValue([{
      id: 'youth-2',
      firstName: 'Jordan',
      lastName: 'Drop In',
    }]);
    api.setSessionAttendance.mockReturnValue(new Promise(resolve => {
      finishSave = resolve;
    }));
    const openSession = { ...session, enrollmentRequired: false, program: 'Drop In' };
    const onSaved = vi.fn();

    render(
      <SessionAttendanceModal
        session={openSession}
        roster={[]}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    expect(await screen.findByRole('checkbox', { name: 'Jordan Drop In' })).not.toBeChecked();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Jordan Drop In' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(api.setSessionAttendance).toHaveBeenCalledExactlyOnceWith('session-1', [{ youthId: 'youth-2', status: 'present', notes: null }]);
    expect(screen.getByRole('searchbox', { name: 'Search Youth attendance' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Jordan Drop In' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    await act(async () => finishSave([]));
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('shows a youth lookup failure alert and disables saving', async () => {
    api.getAttendanceYouth.mockRejectedValue(new Error('Youth unavailable'));
    render(<SessionAttendanceModal session={{ ...session, enrollmentRequired: false }}
      roster={[]}
      onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Youth unavailable');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
