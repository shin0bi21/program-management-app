import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttendanceGroup } from '../../../../../../backend/src/common/contracts/attendance.schemas';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';
import { makeYouthProfile } from '../../../../tests/factories/youth';
import YouthAttendanceModal from './YouthAttendanceModal';

import { getAttendance } from '../../../../common/features/Attendance/api/attendance.api';

vi.mock('../../../../common/features/Attendance/api/attendance.api', () => ({ getAttendance: vi.fn() }));

const sessionNoteApi = vi.hoisted(() => ({
  getSessionNoteReferenceData: vi.fn(),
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
        id: 'note-1', sessionId: 'session-1', category: 'achievement', categoryLabel: 'Achievement',
        details: 'Led the opening activity.',
        createdAt: '2026-07-14T22:00:00.000Z',
        createdBy: 'Bilal Khan',
        youth: [{ youthId: '00000000-0000-4000-8000-000000000001', firstName: 'Jamie', lastName: 'Test' }],
      }],
    },
  ] }],
} satisfies AttendanceGroup;

const youth = makeYouthProfile({ id: attendance.youth[0]!.id });

function openAttendance(onSave = vi.fn<ComponentProps<typeof YouthAttendanceModal>['onSave']>().mockResolvedValue(undefined)) {
  renderOpenModal(YouthAttendanceModal, {
    queryKey: ['youth'], youth, programCycle: attendance.programCycle, canManageSessionNotes: true, onSave,
  });
}

describe('YouthAttendanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionNoteApi.getSessionNoteReferenceData.mockResolvedValue({
      categories: [
        { id: 'general', name: 'General' },
        { id: 'attendance', name: 'Attendance' },
        { id: 'behaviour', name: 'Behaviour' },
        { id: 'achievement', name: 'Achievement' },
      ],
    });
    sessionNoteApi.setSessionNote.mockResolvedValue({});
    vi.mocked(getAttendance).mockResolvedValue({ groups: [attendance] });
  });

  it('shows the selected session note details', async () => {
    openAttendance();

    fireEvent.click(await screen.findByRole('button', { name: 'View session note' }));
    const detailsDialog = screen.getByRole('dialog', { name: 'Session Note' });
    expect(within(detailsDialog).getByText('Led the opening activity.')).toBeInTheDocument();
  });

  it('adds a prelinked youth note and refreshes the attendance notes', async () => {
    openAttendance();

    const teamworkNotes = await screen.findByRole('region', { name: 'Notes for Teamwork' });
    const participant = attendance.youth[0]!;
    const [teamwork, communication] = participant.sessions;
    const savedNote = { ...communication!.sessionNotes[0]!, id: 'note-2', sessionId: teamwork!.id, details: 'Good teamwork' };
    vi.mocked(getAttendance).mockResolvedValue({ groups: [{
      ...attendance,
      youth: [{ ...participant, sessions: [{ ...teamwork!, sessionNotes: [savedNote] }, communication!] }],
    }] });

    fireEvent.click(within(teamworkNotes).getByRole('button', { name: '+ Add Note' }));
    expect(screen.getByRole('heading', { name: 'Add Note' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Link youth' })).not.toBeInTheDocument();
    expect(sessionNoteApi.getSessionRoster).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), { target: { value: 'Good teamwork' } });
    fireEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    fireEvent.click(await screen.findByRole('option', { name: 'General' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sessionNoteApi.setSessionNote).toHaveBeenCalledWith(
      'session-2',
      expect.objectContaining({ details: 'Good teamwork', youthIds: ['00000000-0000-4000-8000-000000000001'] }),
      undefined,
    ));
    const refreshedTeamwork = await screen.findByRole('region', { name: 'Notes for Teamwork' }, { timeout: 2000 });
    expect(within(refreshedTeamwork).getByRole('button', { name: 'View session note' })).toBeInTheDocument();
  });

  it('opens the editor for the selected session note', async () => {
    openAttendance();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit session note' }));
    const editor = screen.getByRole('dialog', { name: 'Edit Note' });
    expect(within(editor).getByRole('textbox', { name: 'Note *' })).toHaveValue('Led the opening activity.');
  });

  it('uses supplied cycle sessions and saves statuses for only the selected youth', async () => {
    const onSave = vi.fn<ComponentProps<typeof YouthAttendanceModal>['onSave']>().mockResolvedValue(undefined);
    openAttendance(onSave);

    expect(await screen.findByText('Teamwork')).toBeInTheDocument();
    expect(screen.getByText('Communication')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: /Attendance for Teamwork/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Late' }));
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
