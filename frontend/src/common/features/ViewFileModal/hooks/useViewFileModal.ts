import { useEffect, useState } from 'react';

interface FileLoadOptions {
  mimeType: string;
  loadFile: (signal: AbortSignal) => Promise<Blob>;
  formatLoadError: (cause: unknown) => string;
}

/**
 * Loads a preview for the mounted viewer body and cancels it when the body unmounts.
 * @example useViewFileModal({ mimeType, loadFile, formatLoadError })
 */
export default function useViewFileModal({ mimeType, loadFile, formatLoadError }: FileLoadOptions) {
  const canPreview = mimeType.startsWith('image/') || mimeType === 'application/pdf' || mimeType === 'text/plain';
  const [result, setResult] = useState<{ file: Blob | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!canPreview) return;

    const controller = new AbortController();
    void loadFile(controller.signal).then(file => {
      if (!controller.signal.aborted) setResult({ file, error: null });
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setResult({ file: null, error: formatLoadError(cause) });
    });
    return () => controller.abort();
  }, [canPreview, loadFile, formatLoadError]);

  return {
    file: result?.file ?? null,
    error: result?.error ?? null,
    loading: canPreview && !result,
  };
}
