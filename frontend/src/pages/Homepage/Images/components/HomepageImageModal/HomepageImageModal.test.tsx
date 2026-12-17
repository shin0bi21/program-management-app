import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import HomepageImageModal from './HomepageImageModal';

describe('HomepageImageModal', () => {
  it('submits the file selected in the upload field', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ComponentProps<typeof HomepageImageModal>['onSave']>().mockResolvedValue(undefined);
    renderWithQueryClient(<HomepageImageModal image={null} isOpen onClose={vi.fn()} onSave={onSave} />);

    const file = new File(['image'], 'homepage.webp', { type: 'image/webp' });
    await user.upload(screen.getByLabelText('Image'), file);
    const caption = screen.getByLabelText('Caption');
    await user.type(caption, 'Youth event');
    fireEvent.submit(caption.closest('form')!);

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith({ image: file, caption: 'Youth event' }, undefined));
  });
});
