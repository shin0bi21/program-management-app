import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SessionAttachment } from '../../../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import { makeProgramSession } from '../../../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../../../tests/queryClientTestUtils';
import SessionAttachmentModal from './SessionAttachmentModal';

vi.mock('../../../../api/sessions.api', () => ({
  getSessionRoster: vi.fn().mockResolvedValue([]),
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
  createdBy: 'Programming Demo',
  youth: [{ youthId: '00000000-0000-4000-8000-000000000001', firstName: 'Maya', lastName: 'Thompson' }],
};

describe('SessionAttachmentModal', () => {
  it('uploads the chosen file when creating an attachment', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ComponentProps<typeof SessionAttachmentModal>['onSave']>().mockResolvedValue(undefined);
    renderWithQueryClient(
      <SessionAttachmentModal queryKey={queryKey} session={session} onClose={vi.fn()} onSave={onSave} />,
    );

    const file = new File(['photo'], 'workshop.png', { type: 'image/png' });
    const titleInput = screen.getByLabelText<HTMLInputElement>('Title');
    fireEvent.change(titleInput, { target: { value: 'Workshop photo' } });
    await user.upload(screen.getByLabelText('File'), file);
    fireEvent.submit(titleInput.form!);

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith({
      title: 'Workshop photo',
      description: null,
      youthIds: [],
      file,
    }));
  });

  it('hides the file input when editing attachment metadata', async () => {
    const onSave = vi.fn<ComponentProps<typeof SessionAttachmentModal>['onSave']>().mockResolvedValue(undefined);
    renderWithQueryClient(
      <SessionAttachmentModal queryKey={queryKey} session={session} attachment={attachment} onClose={vi.fn()} onSave={onSave} />,
    );

    expect(screen.queryByLabelText('File')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed photo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  });
});
