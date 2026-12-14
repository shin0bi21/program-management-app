/**
 * Plans a modal, mounted form hook, and their test outlines in memory.
 * Flow: 1. Validate ownership. 2. Format sources and tests. 3. Return destinations.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a non-trivial form modal, workflow hook, and test outlines without writing files.
 * Rejects unsupported owner paths/names through the shared context validators.
 * @param ownerPath - Repository-relative page or shared-feature directory that owns the modal.
 * @param name - PascalCase domain component name ending in Modal, such as NoteModal.
 * @returns Four formatted source files keyed by their destination paths.
 * @example modalPlan(context, 'frontend/src/common/features', 'NoteModal') // Plans NoteModal and useNoteModal with tests.
 */
export function modalPlan(context: ScaffoldContext, ownerPath: string, name: string): ScaffoldPlan {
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
  const hookName = `use${name}`;
  const title = name.replace(/Modal$/, '');
  const submitStatusImport = context.relativeImport(
    join(directory, 'hooks'),
    join(context.frontendRoot, 'common/components/Modal/submitStatus'),
  );
  const errorHelperImport = context.relativeImport(
    join(directory, 'hooks'),
    join(context.frontendRoot, 'http/errors'),
  );

  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import type { ReactElement } from 'react';
    import FormField from '${fieldImport}';
    import Modal from '${modalImport}';

    import ${hookName}, { type Use${name}Options } from './hooks/${hookName}';

    interface ${name}Props extends Use${name}Options {
      onClose: () => void;
    }

    /**
     * Owns one mounted ${name} draft until close or successful save completion.
     * Callers mount this modal only while open (e.g. \`{target && <${name} key={targetKey} ... />}\`).
     * @example <${name} onSave={saveItem} onClose={closeModal} />
     */
    export default function ${name}({ onSave, onClose }: ${name}Props): ReactElement {
      // TODO: For add/edit modals, accept a non-null discriminated target prop (e.g. { mode: 'add' } | { mode: 'edit'; item }) and let the caller guard and key it.
      const workflow = ${hookName}({ onSave });

      return (
        <Modal
          isOpen
          title="${title}"
          formId="${name}-form"
          status={workflow.submitStatus}
          statusMessages={workflow.statusMessages}
          onClose={onClose}
        >
          <form id="${name}-form" onSubmit={workflow.submit}>
            <FormField id="${name}-title" label="Title">
              <input id="${name}-title" required disabled={workflow.isFormLocked} {...workflow.register('title')} />
            </FormField>
          </form>
        </Modal>
      );
    }
    `,
  );

  const hook = context.sourceFile(
    join(directory, `hooks/${hookName}.ts`),
    `
    import { useForm } from 'react-hook-form';
    import { getFormSubmitStatus } from '${submitStatusImport}';
    import { getErrorMessage } from '${errorHelperImport}';

    // TODO: Prefer Partial<Domain> (or Pick<Domain, ...>) directly at onSave when saving a canonical domain record; keep a named input type only for distinct shapes.
    interface ${title}Input {
      title: string;
    }

    interface ${name}Draft {
      title: string;
    }

    export interface Use${name}Options {
      onSave: (input: ${title}Input) => Promise<void>;
    }

    /**
     * Owns the mounted ${name} draft, validation, feedback, and save handoff.
     * @example ${hookName}({ onSave }) // submits validated payload through the opening owner
     */
    export default function ${hookName}({ onSave }: Use${name}Options) {
      // TODO: Initialize once from the supplied edit record or add defaults.
      // Name incoming context by its domain fields and match defaultValues to the form's DOM order.
      // This form mounts while open; close/save completion unmounts its draft and feedback.
      const { register, handleSubmit, setError, formState } = useForm<${name}Draft>({
        defaultValues: { title: '' },
      });
      const error = formState.errors.root?.submission?.message;
      const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

      // TODO: Replace the example field and wire domain validation and remote option lookups.
      // Put modal-exclusive option-lookup endpoints in a colocated api/ directory and import them directly in this hook instead of passing loader props through the modal.
      // Load only selector choices not already supplied; do not fetch an already-loaded edit record again.
      // Delegate persistence and cache/view sync to the opening owner's onSave callback.
      const submit = handleSubmit(async draft => {
        const title = draft.title.trim();
        if (!title) {
          setError('root.submission', { message: 'Title is required.' });
          return;
        }

        try {
          await onSave({ title });
        } catch (cause) {
          setError('root.submission', { message: getErrorMessage(cause, 'Unable to save ${title.toLowerCase()}.') });
        }
      });

      return {
        register,
        submit,
        isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
        submitStatus,
        statusMessages: {
          submitting: 'Saving ${title.toLowerCase()}…',
          success: '${title} saved.',
          error,
        },
      };
    }
    `,
  );
  const componentTest = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    import { describe, it } from 'vitest';

    // Shared Modal tests cover feedback rendering, dismissal, and delayed close.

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
      it.todo('validates and submits the exact command');
    });
    `,
  );

  return {
    files: new Map([
      [join(directory, `${name}.tsx`), component],
      [join(directory, `${name}.test.tsx`), componentTest],
      [join(directory, `hooks/${hookName}.ts`), hook],
      [join(directory, `hooks/${hookName}.test.ts`), hookTest],
    ]),
  };
}
