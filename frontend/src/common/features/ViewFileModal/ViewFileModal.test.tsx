import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderOpenModal } from '../../../tests/queryClientTestUtils';
import ViewFileModal from './ViewFileModal';

const panzoom = vi.hoisted(() => ({
  destroy: vi.fn(),
  reset: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
  zoomWithWheel: vi.fn(),
}));
const onZoomSetup = vi.hoisted(() => vi.fn());

vi.mock('@panzoom/panzoom', () => ({
  default: vi.fn(() => {
    onZoomSetup();
    return panzoom;
  }),
}));

describe('ViewFileModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:file-preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
  });

  it('previews an image, provides zoom controls, downloads it, and releases resources', async () => {
    const zoomButtons = ['Zoom in', 'Zoom out', 'Reset'];
    onZoomSetup.mockImplementationOnce(() => {
      for (const name of zoomButtons) expect(screen.getByRole('button', { name })).toBeDisabled();
    });

    renderOpenModal(ViewFileModal, {
      title: 'Workshop photo',
      mimeType: 'image/png',
      loadFile: async () => new Blob(['image'], { type: 'image/png' }),
      formatLoadError: () => 'Preview unavailable',
      downloadName: 'workshop.png',
    });

    expect(await screen.findByRole('img', { name: 'Workshop photo' })).toHaveAttribute('src', 'blob:file-preview');
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('download', 'workshop.png');

    await waitFor(() => {
      for (const name of zoomButtons) expect(screen.getByRole('button', { name })).toBeEnabled();
    });
    expect(onZoomSetup).toHaveBeenCalledOnce();
    for (const name of zoomButtons) fireEvent.click(screen.getByRole('button', { name }));
    expect(panzoom.zoomIn).toHaveBeenCalledWith({ animate: true });
    expect(panzoom.zoomOut).toHaveBeenCalledWith({ animate: true });
    expect(panzoom.reset).toHaveBeenCalledWith({ animate: true });

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(panzoom.destroy).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:file-preview');
  });
});
