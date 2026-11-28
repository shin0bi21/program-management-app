import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionAttachment } from '../../../../types';
import { makeProgramSession } from '../../../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../../../tests/queryClientTestUtils';
import SessionAttachmentModal from './SessionAttachmentModal';

const api = vi.hoisted(() => ({
  createSessionAttachment: vi.fn(),
  getSessionRoster: vi.fn(),
  updateSessionAttachment: vi.fn(),
}));

vi.mock('../api/sessionAttachments.api', () => ({
  createSessionAttachment: api.createSessionAttachment,
  updateSessionAttachment: api.updateSessionAttachment,
}));
vi.mock('../../../../api/sessions.api', () => ({
  getSessionRoster: api.getSessionRoster,
}));

const queryKey = ['sessions'] as const;
const session = makeProgramSession();
const attachment: SessionAttachment = {
  id: 'attachment-1',
  sessionId: session.id,
  title: 'Workshop photo',
  description: 'Youth presenting their work.',
  originalFilename: 'IMG_0042.png',
  mimeType: 'image/png',
  fileSize: 2048,
  createdAt: '2026-07-28T23:30:00.000Z',
  updatedAt: '2026-07-28T23:30:00.000Z',
  createdByName: 'Programming Demo',
  youth: [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson' }],
};

describe('SessionAttachmentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSessionRoster.mockResolvedValue([
      { youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson', status: null, notes: null },
    ]);
    api.createSessionAttachment.mockResolvedValue({});
    api.updateSessionAttachment.mockResolvedValue({});
  });

  it('locks upload fields while pending and reports completion', async () => {
    const user = userEvent.setup();
    let resolveUpload!: () => void;
    api.createSessionAttachment.mockReturnValue(new Promise(resolve => {
      resolveUpload = () => resolve({});
    }));
    const onSaved = vi.fn().mockResolvedValue(undefined);
    renderWithQueryClient(
      <SessionAttachmentModal queryKey={queryKey} session={session} onClose={vi.fn()} onSaved={onSaved} />,
    );

    await screen.findByLabelText('Maya Thompson');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Workshop photo' } });
    await user.upload(screen.getByLabelText('File'), new File(['photo'], 'workshop.png', { type: 'image/png' }));
    fireEvent.click(screen.getByLabelText('Maya Thompson'));
    fireEvent.submit(screen.getByLabelText('Title').closest('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByLabelText('Title')).toBeDisabled());
    expect(screen.getByRole('checkbox', { name: 'Maya Thompson' })).toBeDisabled();
    expect(screen.getByLabelText('File')).toBeDisabled();
    expect(screen.getByLabelText('Description (optional)')).toBeDisabled();

    await act(async () => resolveUpload());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(await screen.findByText('Attachment successfully added.')).toBeInTheDocument();
  });

  it('hides the file input when editing attachment metadata', async () => {
    const onSaved = vi.fn();
    renderWithQueryClient(
      <SessionAttachmentModal queryKey={queryKey} session={session} attachment={attachment} onClose={vi.fn()} onSaved={onSaved} />,
    );

    expect(await screen.findByLabelText('Maya Thompson')).toBeChecked();
    expect(screen.queryByLabelText('File')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed photo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(await screen.findByText('Attachment successfully updated.')).toBeInTheDocument();
  });
});
