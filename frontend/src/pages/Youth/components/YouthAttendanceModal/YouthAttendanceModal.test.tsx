import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttendanceGroup } from '../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import { renderWithQueryClient as render } from '../../../../tests/queryClientTestUtils';
import { makeYouthProfile } from '../../../../tests/factories/youth';
import YouthAttendanceModal from './YouthAttendanceModal';

const sessionNoteApi = vi.hoisted(() => ({
  getSessionRoster: vi.fn(),
  setSessionNote: vi.fn(),
  unlinkSessionNoteYouth: vi.fn(),
}));

vi.mock('../../../Programming/Sessions/api/sessions.api', () => sessionNoteApi);

const attendance = {
  programCycle: {
    programId: 'program-1',
    cycleId: 'cycle-1',
    cycle: 'Summer 2026',
    program: 'Soft Skills',
    enrollmentRequired: true,
  },
  averageAttendance: 50,
  youth: [{ id: '00000000-0000-4000-8000-000000000001', firstName: 'Jamie', lastName: 'Test', presentCount: 1, lateCount: 0, absentCount: 1, sessions: [
    {
      id: 'session-2', sessionType: 'Regular', title: 'Teamwork',
      date: '2026-07-21', startTime: '17:00', completed: true,
      cancelledAt: null, status: null, notes: null, sessionNotes: [],
    },
    {
      id: 'session-1', sessionType: 'Regular', title: 'Communication',
      date: '2026-07-14', startTime: '17:00', completed: true,
      cancelledAt: null, status: 'present', notes: 'Participated fully',
      sessionNotes: [{
        id: 'note-1', sessionId: 'session-1', category: 'achievement',
        details: 'Led the opening activity.',
        createdAt: '2026-07-14T22:00:00.000Z',
        createdBy: 'Bilal Khan',
        youth: [{ youthId: '00000000-0000-4000-8000-000000000001', firstName: 'Jamie', lastName: 'Test' }],
      }],
    },
  ] }],
} satisfies AttendanceGroup;

describe('YouthAttendanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionNoteApi.setSessionNote.mockResolvedValue({});
  });

  it('opens and closes details for the selected session note', () => {
    render(
      <YouthAttendanceModal
        youth={makeYouthProfile({ id: '00000000-0000-4000-8000-000000000001' })}
        attendance={attendance}
        refresh={vi.fn().mockResolvedValue(undefined)}
        canManageSessionNotes
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'View session note' }));
    const detailsDialog = screen.getByRole('dialog', { name: 'Session Note' });
    expect(screen.getByText('Led the opening activity.')).toBeInTheDocument();
    fireEvent.click(within(detailsDialog).getByText('Close'));
    expect(screen.queryByRole('dialog', { name: 'Session Note' })).not.toBeInTheDocument();
  });

  it('adds a prelinked youth note without showing link controls', async () => {
    render(
      <YouthAttendanceModal
        youth={makeYouthProfile({ id: '00000000-0000-4000-8000-000000000001' })}
        attendance={attendance}
        refresh={vi.fn().mockResolvedValue(undefined)}
        canManageSessionNotes
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const teamworkNotes = screen.getByRole('region', { name: 'Notes for Teamwork' });
    fireEvent.click(within(teamworkNotes).getByRole('button', { name: '+ Add Note' }));
    expect(screen.getByRole('heading', { name: 'Add Note' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Link youth' })).not.toBeInTheDocument();
    expect(sessionNoteApi.getSessionRoster).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: 'Good teamwork' } });
    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'General' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sessionNoteApi.setSessionNote).toHaveBeenCalledWith(
      'session-2',
      expect.objectContaining({ details: 'Good teamwork', youthIds: ['00000000-0000-4000-8000-000000000001'] }),
      undefined,
    ));
  });

  it('opens the editor for the selected session note', () => {
    render(
      <YouthAttendanceModal
        youth={makeYouthProfile({ id: '00000000-0000-4000-8000-000000000001' })}
        attendance={attendance}
        refresh={vi.fn().mockResolvedValue(undefined)}
        canManageSessionNotes
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit session note' }));
    const editor = screen.getByRole('dialog', { name: 'Edit Note' });
    expect(within(editor).getByRole('textbox', { name: 'Note *' })).toHaveValue('Led the opening activity.');
  });

  it('uses supplied cycle sessions and saves statuses for only the selected youth', async () => {
    const onSave = vi.fn<ComponentProps<typeof YouthAttendanceModal>['onSave']>().mockResolvedValue(undefined);
    render(
      <YouthAttendanceModal
        youth={makeYouthProfile({ id: '00000000-0000-4000-8000-000000000001' })}
        attendance={attendance}
        refresh={vi.fn().mockResolvedValue(undefined)}
        canManageSessionNotes={false}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    expect(screen.getByText('Teamwork')).toBeInTheDocument();
    expect(screen.getByText('Communication')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Attendance for Teamwork/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Late' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      { programId: 'program-1', cycleId: 'cycle-1' },
      [
        { sessionId: 'session-2', status: 'late', notes: null },
        { sessionId: 'session-1', status: 'present', notes: 'Participated fully' },
      ],
    ));
    expect(await screen.findByText('Youth attendance saved.')).toBeInTheDocument();
  });
});
