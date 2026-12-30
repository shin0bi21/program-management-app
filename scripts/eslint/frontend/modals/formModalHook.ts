// ESLint rule keeping form modal hook imports and returned key names in the standard shape.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { FORM_MODAL_HOOK_FILE, MODAL_SCAFFOLD_COMMAND } from '../../../architecture/frontend.ts';
import { repositoryPath } from '../../helpers.ts';

const MODAL_OWNED_KEYS = new Set(['isOpen', 'save', 'statusMessages', 'isFormLocked', 'error']);
const FORM_LIBRARY_KEYS = new Set(['setValue', 'getValues', 'onValid']);

type KeyMessage = 'modalOwnedKey' | 'formLibraryKey';

/**
 * Names the key rule a returned key breaks, or undefined when the name is allowed.
 * @example keyViolation('isOpen') // 'modalOwnedKey'
 */
function keyViolation(key: string): KeyMessage | undefined {
  if (FORM_LIBRARY_KEYS.has(key)) return 'formLibraryKey';
  return MODAL_OWNED_KEYS.has(key) ? 'modalOwnedKey' : undefined;
}

/**
 * Checks a form modal hook (a modal hook that calls useForm) by name only: it does not import useMutation, leaves
 * lifecycle keys to the shared Modal, and does not expose react-hook-form internals.
 */
export const formModalHook: TSESLint.RuleModule<'noUseMutation' | KeyMessage, []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep form modal hook imports and returned key names in the standard shape.' },
    schema: [],
    messages: {
      noUseMutation: `Modal handles submission. Expose validated form input from this hook (${MODAL_SCAFFOLD_COMMAND}).`,
      modalOwnedKey: `The shared Modal owns {{key}}; do not return it from the form hook (${MODAL_SCAFFOLD_COMMAND}).`,
      formLibraryKey: `Do not expose react-hook-form's {{key}}; return register, control, errors, draft, or handleSubmit (${MODAL_SCAFFOLD_COMMAND}).`,
    },
  },
  defaultOptions: [],
  create(context) {
    if (!FORM_MODAL_HOOK_FILE.test(repositoryPath(context.filename))) return {};

    let callsUseForm = false;
    const mutationImports: TSESTree.ImportSpecifier[] = [];
    const returnedKeys: TSESTree.Identifier[] = [];
    return {
      'ImportDeclaration[source.value="@tanstack/react-query"] > ImportSpecifier[imported.name="useMutation"]'(
        node: TSESTree.ImportSpecifier,
      ) {
        mutationImports.push(node);
      },
      'CallExpression[callee.name="useForm"]'() {
        callsUseForm = true;
      },
      'ExportDefaultDeclaration > FunctionDeclaration > BlockStatement > ReturnStatement > ObjectExpression > Property[key.type="Identifier"]'(
        node: TSESTree.Property,
      ) {
        if (node.key.type === 'Identifier') returnedKeys.push(node.key);
      },
      'Program:exit'() {
        if (!callsUseForm) return;
        for (const node of mutationImports) context.report({ node, messageId: 'noUseMutation' });
        for (const key of returnedKeys) {
          const messageId = keyViolation(key.name);
          if (messageId) context.report({ node: key, messageId, data: { key: key.name } });
        }
      },
    };
  },
};
