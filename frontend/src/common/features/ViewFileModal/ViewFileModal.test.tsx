import { fireEvent, screen } from '@testing-library/react';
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

vi.mock('@panzoom/panzoom', () => ({
  default: vi.fn(() => panzoom),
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
    renderOpenModal(ViewFileModal, {
      title: 'Workshop photo',
      mimeType: 'image/png',
      loadFile: async () => new Blob(['image'], { type: 'image/png' }),
      formatLoadError: () => 'Preview unavailable',
      downloadName: 'workshop.png',
    });

    expect(await screen.findByRole('img', { name: 'Workshop photo' })).toHaveAttribute('src', 'blob:file-preview');
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('download', 'workshop.png');

    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(panzoom.zoomIn).toHaveBeenCalledWith({ animate: true });
    expect(panzoom.zoomOut).toHaveBeenCalledWith({ animate: true });
    expect(panzoom.reset).toHaveBeenCalledWith({ animate: true });

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(panzoom.destroy).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:file-preview');
  });
});
