import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionAttachment } from '../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import { makeProgramSession } from '../../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../../tests/queryClientTestUtils';
import SessionAttachmentsDashboard from './SessionAttachmentsDashboard';
import type SessionAttachmentModal from './SessionAttachmentModal/SessionAttachmentModal';
import SessionAttachmentViewerModal from './SessionAttachmentViewerModal/SessionAttachmentViewerModal';

const queryKey = ['sessions'] as const;
const api = vi.hoisted(() => ({
  createSessionAttachment: vi.fn(),
  deleteSessionAttachment: vi.fn(),
  getSessionAttachments: vi.fn(),
  setSessionAttachment: vi.fn(),
}));
const childProps = vi.hoisted(() => ({
  editor: null as ComponentProps<typeof SessionAttachmentModal> | null,
}));

vi.mock('./api/sessionAttachments.api', () => api);
vi.mock('./SessionAttachmentModal/SessionAttachmentModal', () => ({
  default: (props: ComponentProps<typeof SessionAttachmentModal>) => {
    childProps.editor = props;
    return props.session ? <div role="dialog" aria-label="Attachment editor" /> : null;
  },
}));
vi.mock('./SessionAttachmentViewerModal/SessionAttachmentViewerModal', () => ({
  default: vi.fn(() => null),
}));

const session = makeProgramSession();

const attachment: SessionAttachment = {
  id: 'attachment-1',
  sessionId: session.id,
  title: 'Workshop photo',
  description: 'Youth presenting their work.',
  filename: 'IMG_0042.png',
  mimeType: 'image/png',
  fileSize: 2048,
  createdAt: '2026-07-28T23:30:00.000Z',
  createdBy: 'Programming Demo',
  youth: [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson' }],
};

describe('SessionAttachmentsDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    childProps.editor = null;
    api.getSessionAttachments.mockResolvedValue([]);
    api.deleteSessionAttachment.mockResolvedValue({});
  });

  it('owns unselected, empty, and add-attachment states', async () => {
    const view = renderWithQueryClient(
      <SessionAttachmentsDashboard queryKey={queryKey} session={null} canWrite />,
    );
    expect(screen.getByText('No session selected.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add attachments' })).toBeDisabled();
    expect(api.getSessionAttachments).not.toHaveBeenCalled();

    view.unmount();
    renderWithQueryClient(
      <SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />,
    );
    expect(screen.getByRole('status', { name: 'Loading attachments…' })).toBeInTheDocument();
    expect(await screen.findByText('No attachments.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add attachments' }));
    expect(screen.getByRole('dialog', { name: 'Attachment editor' })).toBeInTheDocument();
    expect(childProps.editor).toMatchObject({
      session,
      queryKey,
    });
  });

  it('lists attachments and passes the selected attachment to the viewer', async () => {
    api.getSessionAttachments.mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    expect(await screen.findByText(attachment.title)).toBeInTheDocument();
    expect(screen.queryByText(attachment.filename)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `View ${attachment.title}` }));
    expect(vi.mocked(SessionAttachmentViewerModal).mock.lastCall?.[0]).toEqual({ attachment });
  });

  it('passes the selected attachment to the editor', async () => {
    api.getSessionAttachments.mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    await screen.findByText(attachment.title);
    fireEvent.click(screen.getByRole('button', { name: `Edit ${attachment.title}` }));
    expect(screen.getByRole('dialog', { name: 'Attachment editor' })).toBeInTheDocument();
    expect(childProps.editor).toMatchObject({ session, attachment });
  });

  it('deletes through the dashboard-owned confirmation and refreshes the list', async () => {
    api.getSessionAttachments.mockResolvedValueOnce([attachment]).mockResolvedValue([]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    await screen.findByText(attachment.title);
    fireEvent.click(screen.getByRole('button', { name: `Delete ${attachment.title}` }));
    const deleteModal = screen.getByRole('dialog', { name: 'Delete Attachment' });
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(api.deleteSessionAttachment).toHaveBeenCalledWith(
      session.id,
      attachment.id,
    ));
    await waitFor(() => expect(screen.queryByText(attachment.title)).not.toBeInTheDocument());
  });

  it('recovers when attachments fail to load', async () => {
    api.getSessionAttachments.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);
    expect(await screen.findByText('Session attachments unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText(attachment.title)).toBeInTheDocument();
  });
});
