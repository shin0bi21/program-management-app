/**
 * Plans a modal, mounted form hook, and their test outlines in memory.
 * Flow: 1. Validate ownership. 2. Format sources and tests. 3. Return destinations.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

export const FORM_MODAL_HOOK_FILE = /\/hooks\/use[A-Z]\w*Modal\.tsx?$/;
export const FORM_MODAL_VIEW_FILE = /\/([A-Z]\w*Modal)\.tsx$/;
export const MODAL_COMPONENT_IMPORT = /\/(?:[A-Z]\w*)?Modal(?:\.tsx)?$/;
export const SHARED_MODAL_IMPORT = /\/Modal(?:\.tsx)?$/;
export const FORM_MODAL_BINDING = 'form';
export const CALLER_MODAL_PROPS = new Set(['id', 'isOpen', 'onClose', 'save', 'formId', 'footer', 'action', 'statusMessages']);
export const BANNED_FORM_MODAL_HOOK_KEY = /^(?:setValue|getValues|onValid|isFormLocked|isOpen|save|statusMessages|error|(?:toggle|update|change|on)[A-Z]\w*)$/;
export const MODAL_SCAFFOLD_COMMAND = 'npm run scaffold:frontend -- modal <owner-path> <NameModal>';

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
  const featuresRoot = join(context.repoRoot, 'backend/src/features');
  const viewContracts = context.relativeImport(directory, featuresRoot);
  const hookContracts = context.relativeImport(join(directory, 'hooks'), featuresRoot);

  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import FormField from '${fieldImport}';
    import Modal, { type ModalContentProps } from '${modalImport}';
    import type { ${title}, Set${title}Input } from '${viewContracts}/<feature>/contracts/<item>.schemas';
    import ${hookName} from './hooks/${hookName}';

    export interface ${name}Props {
      record?: ${title};
      onSave: (input: Set${title}Input, record?: ${title}) => Promise<void>;
    }

    /**
     * Supplies the ${title} form and save action for one opening.
     * @example openModal(${name}, { record, onSave: save })
     */
    export default function ${name}(data: ${name}Props) {
      return <Modal
        data={data}
        title={data.record ? 'Edit ${title}' : 'Add ${title}'}
        content={${title}Form}
        onSave={(input, { record, onSave }) => onSave(input, record)}
      />;
    }

    /** Renders the mounted draft and validates it before saving. */
    function ${title}Form(props: ModalContentProps<${name}Props, Set${title}Input>) {
      const ${FORM_MODAL_BINDING} = ${hookName}(props.data);

      return <form id={props.formId} ref={props.formRef} onSubmit={${FORM_MODAL_BINDING}.handleSubmit(props.onSave)}>
        <FormField id="${name}-title" label="Title" error={${FORM_MODAL_BINDING}.errors.title?.message}>
          <input id="${name}-title" required {...${FORM_MODAL_BINDING}.register('title')} />
        </FormField>
      </form>;
    }
    `,
  );

  const hook = context.sourceFile(
    join(directory, `hooks/${hookName}.ts`),
    `
    import { useForm } from 'react-hook-form';
    import { zodResolver } from '@hookform/resolvers/zod';

    // TODO: Point at the feature's existing request contract.
    import { set${title}Schema } from '${hookContracts}/<feature>/contracts/<item>.schemas';
    import type { ${name}Props } from '../${name}';

    /** Initializes and validates the mounted ${title} draft. */
    export default function ${hookName}({ record }: Pick<${name}Props, 'record'>) {
      // Load any choices the form needs from their owner. Return their loading and error states.
      const form = useForm({
        resolver: zodResolver(set${title}Schema.body),
        defaultValues: { title: record?.title ?? '' },
      });

      return {
        register: form.register,
        errors: form.formState.errors,
        handleSubmit: form.handleSubmit,
      };
    }
    `,
  );
  const componentTest = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    import { describe, it } from 'vitest';

    // Open with renderOpenModal from the frontend test helpers.
    // Cover this form's fields and payload. Modal owns lifecycle coverage.

    describe('${name}', () => {
      it.todo('renders the domain fields and submits the expected payload');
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
      it.todo('saves the exact payload; the contract owns validation and Modal owns save feedback');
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
