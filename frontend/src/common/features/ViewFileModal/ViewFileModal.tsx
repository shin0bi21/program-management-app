import Button from '../../components/Button/Button';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Modal, { type ModalContentProps } from '../../components/Modal/Modal';
import MessageOverlay from '../../components/MessageOverlay/MessageOverlay';
import useViewFileModal from './hooks/useViewFileModal';
import useFilePreview from './hooks/useFilePreview';
import './ViewFileModal.css';

export type ViewFileData = Parameters<typeof useViewFileModal>[0] & {
  title: string;
  downloadName?: string;
  downloadLabel?: string;
  onDownload?: () => void | Promise<void>;
};

/** Opens a preview for the supplied file request. */
export default function ViewFileModal({ maxWidth = '900px', ...data }: ViewFileData & { maxWidth?: string }) {
  return <Modal data={data} title={data.title} content={FilePreview} maxWidth={maxWidth} />;
}

/** Loads and previews the file supplied when the viewer opens. */
function FilePreview({ data }: ModalContentProps<ViewFileData, never>) {
  const { title, mimeType, downloadName, downloadLabel = 'Download', onDownload } = data;
  const { file, loading, error } = useViewFileModal(data);
  const preview = useFilePreview(file, mimeType);
  const { imageRef, previewUrl, isImage, canPreview, isZoomReady } = preview;

  let downloadAction = null;
  if (previewUrl && downloadName) {
    downloadAction = (
      <a className="btn download" href={previewUrl} download={downloadName}>{downloadLabel}</a>
    );
  } else if (onDownload) {
    downloadAction = <Button onClick={() => void onDownload()}>{downloadLabel}</Button>;
  }

  let previewContent = null;
  if (loading) {
    previewContent = (
      <div className="loading" role="status">
        <LoadingSpinner />
        <span>Loading preview…</span>
      </div>
    );
  } else if (error) {
    previewContent = <MessageOverlay inline messages={[error]} />;
  } else if (previewUrl && isImage) {
    previewContent = <img ref={imageRef} src={previewUrl} alt={title} />;
  } else if (previewUrl && canPreview) {
    previewContent = <iframe src={previewUrl} title={`${title} preview`} />;
  } else if (!canPreview) {
    previewContent = <p>This file type cannot be previewed here. Download it to open it.</p>;
  }

  return <div className="view-file-modal">
    <div className="controls">
      {isImage && previewUrl && <div role="toolbar" aria-label="Image zoom controls">
        <Button size="sm" variant="secondary" disabled={!isZoomReady} onClick={preview.zoomOut}>
          Zoom out
        </Button>
        <Button size="sm" variant="secondary" disabled={!isZoomReady} onClick={preview.resetZoom}>
          Reset
        </Button>
        <Button size="sm" variant="secondary" disabled={!isZoomReady} onClick={preview.zoomIn}>
          Zoom in
        </Button>
      </div>}
      <div className="actions">
        {downloadAction}
      </div>
    </div>
    <div className="preview">
      {previewContent}
    </div>
  </div>;
}
