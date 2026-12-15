import type { ComponentProps } from 'react';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import SessionAttendanceModal from './SessionAttendanceModal';

const api = vi.hoisted(() => ({
  getYouthReferences: vi.fn(),
}));

vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => api);

const session = makeProgramSession({
  date: '2026-07-28', startTime: '17:00',
  endTime: '19:30',
});

describe('SessionAttendanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getYouthReferences.mockResolvedValue([]);
  });

  it('checks in an existing youth and locks the pending attendance draft', async () => {
    const user = userEvent.setup();
    let finishSave: () => void = () => {};
    api.getYouthReferences.mockResolvedValue([{
      id: 'youth-2',
      firstName: 'Jordan',
      lastName: 'Drop In',
    }]);
    const onSave = vi.fn<ComponentProps<typeof SessionAttendanceModal>['onSave']>(() => new Promise<void>(resolve => {
      finishSave = resolve;
    }));
    const openSession = { ...session, enrollmentRequired: false, program: 'Drop In' };

    render(
      <SessionAttendanceModal
        session={openSession}
        roster={[]}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    expect(await screen.findByRole('checkbox', { name: 'Jordan Drop In' })).not.toBeChecked();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Jordan Drop In' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith([{ youthId: 'youth-2', status: 'present', notes: null }]);
    expect(screen.getByRole('textbox', { name: 'Search Youth attendance' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Jordan Drop In' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    await act(async () => finishSave());
  });

  it('shows a youth lookup failure alert and disables saving', async () => {
    api.getYouthReferences.mockRejectedValue(new Error('Youth unavailable'));
    render(<SessionAttendanceModal session={{ ...session, enrollmentRequired: false }}
      roster={[]}
      onClose={vi.fn()} onSave={vi.fn().mockResolvedValue(undefined)} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Youth unavailable');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
