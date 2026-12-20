import { createElement, useContext, useEffect, useId, useState, type ComponentType, type KeyboardEvent, type ReactNode, type RefCallback } from 'react';
import { useMutation } from '@tanstack/react-query';

import ModalBody from './components/ModalBody';
import ModalFooter from './components/ModalFooter';
import ModalHeader from './components/ModalHeader';
import useModalFocusTrap from './hooks/useModalFocusTrap';
import { ModalInstanceContext } from './modalContext';
import './Modal.css';

export interface ModalContentProps<Data, Input> {
  data: Data;
  onSave: (input: Input) => void;
  formId: string;
  formRef: RefCallback<HTMLFormElement>;
}

interface ModalProps<Data, Input> {
  data: Data;
  title: ReactNode | ((data: Data) => ReactNode);
  onSave?: (input: Input, data: Data) => Promise<void>;
  saveLabel?: string;
  saveVariant?: 'primary' | 'danger' | ((data: Data) => 'primary' | 'danger');
  successMessage?: (data: Data, input: Input) => string | undefined;
  maxWidth?: string;
  content: ComponentType<ModalContentProps<Data, Input>>;
}

/**
 * Owns submission, feedback, and dismissal for one active opening.
 * The form attaches formRef when required data is ready. Save remains disabled until then.
 * @example <Modal data={program} title="Program" content={ProgramForm} onSave={save} />
 */
export default function Modal<Data, Input>({
  data, title, onSave, content, saveLabel = 'Save', saveVariant = 'primary', successMessage, maxWidth = '500px',
}: ModalProps<Data, Input>) {
  const instance = useContext(ModalInstanceContext);
  const dismiss = instance?.dismiss;
  const suspended = instance?.suspended;
  const id = useId();
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const mutation = useMutation({
    mutationFn: (input: Input) => onSave?.(input, data) ?? Promise.resolve(),
    gcTime: 0,
  });
  const { mutate, status, error } = mutation;
  const locked = status === 'pending' || status === 'success';
  const containerRef = useModalFocusTrap(instance?.opener);

  useEffect(() => {
    if (suspended) return;

    // Recover focus when a handoff's trigger unmounts or submission disables the focused control.
    const container = containerRef.current;
    if (container && !container.contains(document.activeElement)) container.focus();
  }, [containerRef, status, suspended]);

  useEffect(() => {
    if (!dismiss || status !== 'success') return;

    const timer = setTimeout(dismiss, 1000);
    return () => clearTimeout(timer);
  }, [dismiss, status]);

  if (!instance || !dismiss) return null;

  const titleId = `${id}-title`;
  const formId = `${id}-form`;

  /** Hands validated form input to the opening's save action. */
  const save = (input: Input) => {
    if (locked || !form || !onSave) return;

    setAttempt(count => count + 1);
    mutate(input);
  };

  /** Handles Escape without forwarding it to an enclosing modal. */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;

    event.preventDefault();
    event.stopPropagation();
    if (!locked) dismiss();
  };

  return <div className="modal-overlay" hidden={suspended}>
    <div ref={containerRef} onKeyDown={handleKeyDown} className="modal-container"
      role={suspended ? undefined : 'dialog'} aria-modal={suspended ? undefined : true}
      aria-labelledby={titleId} tabIndex={-1} style={{ maxWidth }}>
      <ModalHeader title={typeof title === 'function' ? title(data) : title} titleId={titleId} locked={locked} close={dismiss} />
      <ModalBody attempt={attempt} status={status} error={error} locked={locked}
        successMessage={mutation.isSuccess ? successMessage?.(data, mutation.variables) : undefined}
        content={createElement(content, { data, formId, formRef: setForm, onSave: save })} />
      {onSave && <ModalFooter formId={formId} disabled={locked || !form} label={saveLabel} variant={typeof saveVariant === 'function' ? saveVariant(data) : saveVariant} />}
    </div>
  </div>;
}
