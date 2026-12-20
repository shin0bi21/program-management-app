import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import useViewFileModal from './useViewFileModal';

type ViewFileModalOptions = Parameters<typeof useViewFileModal>[0];

describe('useViewFileModal', () => {
  it('loads a previewable file and aborts the request on unmount', async () => {
    const file = new Blob(['pdf'], { type: 'application/pdf' });
    const loadFile = vi.fn<ViewFileModalOptions['loadFile']>().mockResolvedValue(file);
    const { result, unmount } = renderHook(() => useViewFileModal(options({ loadFile })));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current).toEqual({ file, loading: false, error: null }));
    const signal = loadFile.mock.calls[0][0];

    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('skips loading unsupported files and formats load failures', async () => {
    const unsupportedLoader = vi.fn<ViewFileModalOptions['loadFile']>();
    const unsupported = renderHook(() => useViewFileModal(options({
      mimeType: 'application/msword',
      loadFile: unsupportedLoader,
    })));
    expect(unsupportedLoader).not.toHaveBeenCalled();
    expect(unsupported.result.current.loading).toBe(false);

    const failed = renderHook(() => useViewFileModal(options({
      loadFile: vi.fn().mockRejectedValue(new Error('failed')),
    })));
    await waitFor(() => expect(failed.result.current.error).toBe('Could not load file.'));
  });
});

/**
 * Supplies a mounted PDF viewer with optional resource-specific overrides.
 * @param overrides - Preview inputs required by the current example.
 * @example options().mimeType // application/pdf
 */
function options(overrides: Partial<ViewFileModalOptions> = {}) {
  return {
    mimeType: 'application/pdf',
    loadFile: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
    formatLoadError: () => 'Could not load file.',
    ...overrides,
  };
}
