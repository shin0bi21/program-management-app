/**
 * Plans a modal, mounted form hook, and their test outlines in memory.
 * Flow: 1. Validate ownership. 2. Format sources and tests. 3. Return destinations.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from './index.ts';

/**
 * Plans a non-trivial form modal, workflow hook, and test outlines without writing files.
 * Rejects unsupported owner paths/names through the shared context validators.
 * @param ownerPath - Repository-relative page or shared-feature directory that owns the modal.
 * @param name - PascalCase domain component name ending in Modal, such as NoteModal.
 * @returns Four formatted source files keyed by their destination paths.
 * @example modalPlan(context, 'frontend/src/common/features', 'NoteModal') // Plans NoteModal and useNoteModal with tests.
 */
export function modalPlan(context: ScaffoldContext, ownerPath: string, name: string): ScaffoldPlan {
  // 1. Validate the requested owner and derive destination names.
  const owner = context.modalOwner(ownerPath);
  const directory = context.componentOwner(owner, name, 'Modal', 'Modal');
  const modalImport = context.relativeImport(
    directory,
    join(context.frontendRoot, 'common/components/Modal/Modal'),
  );
  const fieldImport = context.relativeImport(
    directory,
    join(context.frontendRoot, 'common/components/FormField/FormField'),
  );
  const footerImport = context.relativeImport(
    directory,
    join(context.frontendRoot, 'common/components/Modal/components/ModalFormFooter'),
  );
  const hookName = `use${name}`;
  const title = name.replace(/Modal$/, '');
  const submitLockImport = context.relativeImport(
    join(directory, 'hooks'),
    join(context.frontendRoot, 'common/hooks/useSubmitLock'),
  );
  const submitStatusImport = context.relativeImport(
    join(directory, 'hooks'),
    join(context.frontendRoot, 'common/hooks/useSubmitStatus'),
  );
  const errorHelperImport = context.relativeImport(
    join(directory, 'hooks'),
    join(context.frontendRoot, 'http/errors'),
  );

  // 2. Format the component source without writing destination files.
  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import type { ReactElement } from 'react';
    import FormField from '${fieldImport}';
    import Modal from '${modalImport}';
    import ModalFormFooter from '${footerImport}';

    import ${hookName}, { type ${title}Input } from './hooks/${hookName}';

    interface ${name}Props {
      isOpen: boolean;
      onSave: (input: ${title}Input) => Promise<void>;
      onClose: () => void;
    }

    /**
     * Displays the ${name} form placeholder with feedback supplied by its workflow hook.
     * @example <${name} isOpen onSave={saveItem} onClose={closeModal} />
     */
    export default function ${name}({ isOpen, onSave, onClose }: ${name}Props): ReactElement | null {
      // TODO: For add/edit modals, represent mutually exclusive targets with a discriminated state plus null for closed.
      return isOpen ? <${name}Form onSave={onSave} onClose={onClose} /> : null;
    }

    /**
     * Owns one mounted ${name} draft until close or successful save completion.
     * @example <${name}Form onSave={saveItem} onClose={closeModal} />
     */
    function ${name}Form({ onSave, onClose }: Pick<${name}Props, 'onSave' | 'onClose'>) {
      const workflow = ${hookName}({ onSave });

      return (
        <Modal
          isOpen
          title="${title}"
          status={workflow.submitStatus}
          statusMessage={workflow.statusMessage}
          onClose={onClose}
          footer={(
            <ModalFormFooter
              formId="${name}-form"
              submitStatus={workflow.submitStatus}
              submitDisabled={workflow.isSubmitting}
              onClose={onClose}
            />
          )}
        >
          <form id="${name}-form" onSubmit={workflow.submit}>
            <FormField id="${name}-title" label="Title">
              <input id="${name}-title" required {...workflow.register('title')} />
            </FormField>
          </form>
        </Modal>
      );
    }
    `,
  );

  // 3. Format the companion sources and colocated test outlines.
  const hook = context.sourceFile(
    join(directory, `hooks/${hookName}.ts`),
    `
    import { useForm, type UseFormHandleSubmit, type UseFormRegister } from 'react-hook-form';
    import useSubmitLock from '${submitLockImport}';
    import { getSubmitStatusMessage, useSubmitStatus, type SubmitStatus } from '${submitStatusImport}';
    import { getErrorMessage } from '${errorHelperImport}';

    export interface ${title}Input {
      title: string;
    }

    interface ${name}Draft {
      title: string;
    }

    interface ${name}Options {
      onSave: (input: ${title}Input) => Promise<void>;
    }

    interface ${name}Result {
      register: UseFormRegister<${name}Draft>;
      submit: ReturnType<UseFormHandleSubmit<${name}Draft>>;
      isSubmitting: boolean;
      submitStatus: SubmitStatus;
      statusMessage: string | undefined;
    }

    /**
     * Owns the mounted ${name} draft, validation, submit lock, and save handoff.
     * @example ${hookName}({ onSave }) // submits validated payload through the opening owner
     */
    export default function ${hookName}({ onSave }: ${name}Options): ${name}Result {
      // TODO: Initialize once from the supplied edit record or add defaults.
      // Name incoming context by its domain fields and match defaultValues to the form's DOM order.
      // This form mounts while open; close/save completion unmounts its draft and feedback.
      const { register, handleSubmit } = useForm<${name}Draft>({ defaultValues: { title: '' } });
      const { tryLock, unlock } = useSubmitLock();
      const { submitStatus, setSubmitStatus, error, setError } = useSubmitStatus();

      // TODO: Replace the example field and wire domain validation and remote option lookups.
      // Import option-lookup APIs directly in this hook instead of passing loader props through the modal.
      // Load only selector choices not already supplied; do not fetch an already-loaded edit record again.
      // Validate before tryLock(), release the lock only on failure (so Modal's success close delay stays locked),
      // and delegate persistence and cache/view sync to the opening owner's onSave callback.
      const submit = handleSubmit(async draft => {
        const title = draft.title.trim();
        if (!title) {
          setError('Title is required.');
          setSubmitStatus('error');
          return;
        }
        if (!tryLock()) return;

        setError('');
        setSubmitStatus('submitting');
        try {
          await onSave({ title });
          setSubmitStatus('success');
        } catch (cause) {
          setError(getErrorMessage(cause, 'Unable to save ${title.toLowerCase()}.'));
          setSubmitStatus('error');
          unlock();
        }
      });

      return {
        register,
        submit,
        isSubmitting: submitStatus === 'submitting' || submitStatus === 'success',
        submitStatus,
        statusMessage: getSubmitStatusMessage(submitStatus, error, {
          submitting: 'Saving ${title.toLowerCase()}…',
          success: '${title} saved.',
        }),
      };
    }
    `,
  );
  const componentTest = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    // Shared Modal tests retain generic dialog, focus, Escape, dismissal, and timer behavior.
    import { describe, it } from 'vitest';

    describe('${name}', () => {
      it.todo('prevents editing context-locked values');
      it.todo('emits domain values while leaving workflow transitions to the hook');
    });
    `,
  );
  const hookTest = context.sourceFile(
    join(directory, `hooks/${hookName}.test.ts`),
    `
    import { describe, it } from 'vitest';

    describe('${hookName}', () => {
      it.todo('initializes supplied edit data or add defaults with contextual locks');
      it.todo('validates and submits the exact command with same-tick locking');
      it.todo('orders authoritative success, retry, failure recovery, and cleanup');
    });
    `,
  );

  // 4. Return all sources together for conflict validation and publication.
  return {
    files: new Map([
      [join(directory, `${name}.tsx`), component],
      [join(directory, `${name}.test.tsx`), componentTest],
      [join(directory, `hooks/${hookName}.ts`), hook],
      [join(directory, `hooks/${hookName}.test.ts`), hookTest],
    ]),
  };
}
