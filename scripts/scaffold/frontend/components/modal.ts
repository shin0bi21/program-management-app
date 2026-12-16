/**
 * Plans a modal, mounted form hook, and their test outlines in memory.
 * Flow: 1. Validate ownership. 2. Format sources and tests. 3. Return destinations.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a non-trivial form modal, its form hook, and test outlines without writing files.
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
    import FormField from '${fieldImport}';
    import Modal from '${modalImport}';

    import ${hookName}, { type Use${name}Options } from './hooks/${hookName}';

    interface ${name}Props extends Use${name}Options {
      onClose: () => void;
    }

    /**
     * Owns one mounted ${name} draft until close or successful save completion.
     * Callers mount this modal only while open (e.g. \`{target && <${name} key={targetKey} ... />}\`).
     * @param props - Save and close callbacks from the opening owner.
     * @example <${name} onSave={saveItem} onClose={closeModal} />
     */
    export default function ${name}(props: ${name}Props) {
      // TODO: For add/edit modals, accept a non-null discriminated target prop (e.g. { mode: 'add' } | { mode: 'edit'; item }) and let the caller guard and key it.
      // Pass props straight to the hook and read inputs as props.x and form state as form.x; Modal locks every field while saving.
      const form = ${hookName}(props);

      // Choice fields take { id, label } options and the draft's selected IDs.
      // <FormField id="${name}-program" label="Program" error={form.programsError}>
      //   <FloatingSelect id="${name}-program" options={form.programOptions} value={form.draft.programId}
      //     onChange={form.selectProgramId} loading={form.programsLoading} />
      // </FormField>
      // <FormFieldGroup label="Cycles">
      //   <Checklist variant="form" ariaLabel="Cycles" options={form.cycleOptions} value={form.draft.cycleIds}
      //     onChange={form.selectCycleIds} loading={form.cyclesLoading} error={form.cyclesError} />
      // </FormFieldGroup>

      return (
        <Modal
          isOpen
          onClose={props.onClose}
          title="${title}"
          formId="${name}-form"
          status={form.submitStatus}
          statusMessages={form.statusMessages}
        >
          <form id="${name}-form" onSubmit={form.submit}>
            <FormField id="${name}-title" label="Title">
              <input id="${name}-title" required {...form.register('title')} />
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
     * @param options - Save callback from the opening owner.
     * @example ${hookName}({ onSave }) // submit() saves the trimmed title
     */
    export default function ${hookName}({ onSave }: Use${name}Options) {
      // TODO: Initialize once from the supplied edit record or add defaults, in the form's DOM order.
      // Bind each custom control with useController and return its field.onChange as select<Field>;
      // return draft (watch()) only when the view reads values, and action ('add' | 'update') for add/edit forms.
      const { register, handleSubmit, setError, formState } = useForm<${name}Draft>({
        defaultValues: { title: '' },
      });
      const error = formState.errors.root?.submission?.message;
      const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

      // TODO: Load selector choices not already supplied here, from a colocated api/ directory, and return them with <choices>Loading and <choices>Error.

      /**
       * Validates the draft, then saves the trimmed title through the opening owner.
       * Save is never disabled for readiness: report each missing or invalid value here.
       * @example await submit() // onSave({ title: 'Spring kickoff' })
       */
      const submit = handleSubmit(async draft => {
        const title = draft.title.trim();
        if (!title) {
          setError('root.submission', { message: 'Enter a title.' });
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
        submitStatus,
        statusMessages: {
          submitting: 'Saving ${title.toLowerCase()}…',
          success: '${title} saved.',
          error,
        },
        submit,
      };
    }
    `,
  );
  const componentTest = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    import { describe, it } from 'vitest';

    // Modal, Checklist, NoteModal, and FloatingSelect prove locking, feedback, dismissal, and list states once.
    // Test only what this view decides itself.

    describe('${name}', () => {
      it.todo('renders context-specific fields, such as a preset value that hides its control');
    });
    `,
  );
  const hookTest = context.sourceFile(
    join(directory, `hooks/${hookName}.test.ts`),
    `
    import { describe, it } from 'vitest';

    // Await select<Field> calls: useController's onChange resolves after validation.

    describe('${hookName}', () => {
      it.todo('initializes supplied edit data or add defaults');
      it.todo('saves the exact payload and reports this form\\'s own domain rules');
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
