import Panzoom, { type PanzoomObject } from '@panzoom/panzoom';
import { useEffect, useRef, useState } from 'react';

/** Creates a preview URL and enables image zoom after its controls are ready. */
export default function useFilePreview(file: Blob | null, mimeType: string) {
  const imageRef = useRef<HTMLImageElement>(null);
  const panzoomRef = useRef<PanzoomObject | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zoomReadyUrl, setZoomReadyUrl] = useState<string | null>(null);
  const isImage = mimeType.startsWith('image/');
  const canPreview = isImage || mimeType === 'application/pdf' || mimeType === 'text/plain';

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => {
    const image = imageRef.current;
    const canvas = image?.parentElement;
    if (!image || !canvas || !previewUrl || !isImage) {
      setZoomReadyUrl(null);
      return undefined;
    }

    const panzoom = Panzoom(image, {
      contain: 'outside',
      maxScale: 6,
      minScale: 1,
      panOnlyWhenZoomed: true,
      step: 0.35,
    });
    const zoomWithWheel = (event: WheelEvent) => panzoom.zoomWithWheel(event);
    canvas.addEventListener('wheel', zoomWithWheel, { passive: false });
    panzoomRef.current = panzoom;
    setZoomReadyUrl(previewUrl);

    return () => {
      canvas.removeEventListener('wheel', zoomWithWheel);
      panzoom.destroy();
      panzoomRef.current = null;
    };
  }, [isImage, previewUrl]);

  return {
    imageRef,
    previewUrl,
    isImage,
    canPreview,
    isZoomReady: isImage && previewUrl !== null && zoomReadyUrl === previewUrl,
    zoomOut: () => panzoomRef.current?.zoomOut({ animate: true }),
    resetZoom: () => panzoomRef.current?.reset({ animate: true }),
    zoomIn: () => panzoomRef.current?.zoomIn({ animate: true }),
  };
}
