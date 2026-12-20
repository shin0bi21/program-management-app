import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SessionAttachment } from '../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import SessionAttachmentRow from './SessionAttachmentRow';

const attachment: SessionAttachment = {
  id: 'attachment-1',
  sessionId: 'session-1',
  title: 'Workshop photo',
  description: 'Youth presenting their work.',
  originalFilename: 'workshop.png',
  mimeType: 'image/png',
  fileSize: 2048,
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
  youth: [],
};

describe('SessionAttachmentRow', () => {
  it('renders the attachment and delegates every available action', () => {
    const onView = vi.fn<ComponentProps<typeof SessionAttachmentRow>['onView']>();
    const onEdit = vi.fn<NonNullable<ComponentProps<typeof SessionAttachmentRow>['onEdit']>>();
    const onDelete = vi.fn<NonNullable<ComponentProps<typeof SessionAttachmentRow>['onDelete']>>();
    render(
      <SessionAttachmentRow
        attachment={attachment}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('Workshop photo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View Workshop photo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Workshop photo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Workshop photo' }));

    expect(onView).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('keeps viewing available without exposing partial management actions', () => {
    render(<SessionAttachmentRow attachment={attachment} onView={vi.fn()} onEdit={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'View Workshop photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Workshop photo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Workshop photo' })).not.toBeInTheDocument();
  });
});
