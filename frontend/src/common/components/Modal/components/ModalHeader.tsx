import type { ReactNode } from 'react';

export default function ModalHeader({ title, titleId, locked, close }: {
  title: ReactNode;
  titleId: string;
  locked: boolean;
  close: () => void;
}) {
  return <div className="modal-header">
    <h2 id={titleId}>{title}</h2>
    <button type="button" className="modal-close" aria-label="Close" onClick={close} disabled={locked}>
      &times;
    </button>
  </div>;
}
