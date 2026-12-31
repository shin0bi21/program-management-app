import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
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

  it('asks for a session before loading attachments', () => {
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={null} canWrite />);

    expect(screen.getByText('Select a session to view attachments.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View attachments' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add attachments' })).toBeDisabled();
    expect(api.getSessionAttachments).not.toHaveBeenCalled();
  });

  it('recovers when attachments fail to load', async () => {
    api.getSessionAttachments.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);
    expect(await screen.findByText('Session attachments unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('Attachments').nextSibling).toHaveTextContent('1'));
  });

  it('shows loading, then the empty message', async () => {
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading attachments…');
    expect(await screen.findByText('No attachments.')).toBeInTheDocument();
  });

  it('lists attachments and passes the selected attachment to the viewer', async () => {
    api.getSessionAttachments.mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    const list = await openList();
    expect(within(list).getByText(attachment.title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `View ${attachment.title}` }));
    expect(vi.mocked(SessionAttachmentViewerModal).mock.lastCall?.[0]).toEqual({ attachment });
  });

  it('hides attachment changes without write permission', async () => {
    api.getSessionAttachments.mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite={false} />);

    await openList();
    expect(screen.getByRole('button', { name: `View ${attachment.title}` })).toBeInTheDocument();
    for (const name of ['Add attachments', `Edit ${attachment.title}`, `Delete ${attachment.title}`]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('uploads a new attachment and counts it', async () => {
    api.getSessionAttachments.mockResolvedValueOnce([]).mockResolvedValue([attachment]);
    api.createSessionAttachment.mockResolvedValue(attachment);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    await screen.findByText('No attachments.');
    fireEvent.click(screen.getByRole('button', { name: 'Add attachments' }));
    expect(childProps.editor).toMatchObject({ session, queryKey });
    expect(childProps.editor!.attachment).toBeUndefined();
    const input = { title: attachment.title, description: null, youthIds: [], file: new File(['photo'], attachment.filename) };
    await act(() => childProps.editor!.onSave(input));

    await waitFor(() => expect(screen.getByText('Attachments').nextSibling).toHaveTextContent('1'));
    expect(api.createSessionAttachment).toHaveBeenCalledExactlyOnceWith(session.id, input);
  });

  it('passes the selected attachment to the editor', async () => {
    api.getSessionAttachments.mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    await openList();
    fireEvent.click(screen.getByRole('button', { name: `Edit ${attachment.title}` }));
    expect(screen.getByRole('dialog', { name: 'Attachment editor' })).toBeInTheDocument();
    expect(childProps.editor).toMatchObject({ session, attachment });
  });

  it('confirms deletion and removes the attachment from the dashboard', async () => {
    api.getSessionAttachments.mockResolvedValue([attachment]);
    renderWithQueryClient(<SessionAttachmentsDashboard queryKey={queryKey} session={session} canWrite />);

    await openList();
    api.getSessionAttachments.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: `Delete ${attachment.title}` }));
    const deleteModal = screen.getByRole('dialog', { name: 'Delete Attachment' });
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Confirm' }));

    const dashboard = screen.getByRole('article', { name: 'Attachments' });
    expect(await within(dashboard).findByText('No attachments.')).toBeInTheDocument();
    expect(api.deleteSessionAttachment).toHaveBeenCalledWith(session.id, attachment.id);
  });
});

/** Opens the full list once its records load. @example await openList() // the list's dialog */
async function openList() {
  const view = screen.getByRole('button', { name: 'View attachments' });
  await waitFor(() => expect(view).toBeEnabled());
  fireEvent.click(view);
  return screen.getByRole('dialog', { name: 'Session Attachments' });
}
