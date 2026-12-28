// ESLint rule keeping form modal hook imports and returned key names in the standard shape.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { FORM_MODAL_HOOK_FILE, MODAL_SCAFFOLD_COMMAND } from '../../../architecture/frontend.ts';
import { repositoryPath } from '../../helpers.ts';

const SETTER_KEY = /^(?:toggle|update|change|on)[A-Z]\w*$/;
const MODAL_OWNED_KEYS = new Set(['isOpen', 'save', 'statusMessages', 'isFormLocked', 'error']);
const FORM_LIBRARY_KEYS = new Set(['setValue', 'getValues', 'onValid']);

type KeyMessage = 'setterName' | 'modalOwnedKey' | 'formLibraryKey';

/**
 * Names the key rule a returned key breaks, or undefined when the name is allowed.
 * @example keyViolation('toggleStatus') // 'setterName'
 */
function keyViolation(key: string): KeyMessage | undefined {
  if (FORM_LIBRARY_KEYS.has(key)) return 'formLibraryKey';
  if (MODAL_OWNED_KEYS.has(key)) return 'modalOwnedKey';
  return SETTER_KEY.test(key) ? 'setterName' : undefined;
}

/**
 * Checks a form modal hook (a modal hook that calls useForm) by name only: it does not import useMutation, names
 * field setters select<Field>, leaves lifecycle keys to the shared Modal, and does not expose react-hook-form internals.
 */
export const formModalHook: TSESLint.RuleModule<'noUseMutation' | KeyMessage, []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep form modal hook imports and returned key names in the standard shape.' },
    schema: [],
    messages: {
      noUseMutation: `Modal handles submission. Expose validated form input from this hook (${MODAL_SCAFFOLD_COMMAND}).`,
      setterName: `Name field setters select<Field> instead of {{key}} (${MODAL_SCAFFOLD_COMMAND}).`,
      modalOwnedKey: `The shared Modal owns {{key}}; do not return it from the form hook (${MODAL_SCAFFOLD_COMMAND}).`,
      formLibraryKey: `Do not expose react-hook-form's {{key}}; return register, control, errors, draft, or handleSubmit (${MODAL_SCAFFOLD_COMMAND}).`,
    },
  },
  defaultOptions: [],
  create(context) {
    if (!FORM_MODAL_HOOK_FILE.test(repositoryPath(context.filename))) return {};

    let callsUseForm = false;
    const returnedKeys: TSESTree.Identifier[] = [];
    return {
      'ImportDeclaration[source.value="@tanstack/react-query"] > ImportSpecifier[imported.name="useMutation"]'(
        node: TSESTree.ImportSpecifier,
      ) {
        context.report({ node, messageId: 'noUseMutation' });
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
        for (const key of returnedKeys) {
          const messageId = keyViolation(key.name);
          if (messageId) context.report({ node: key, messageId, data: { key: key.name } });
        }
      },
    };
  },
};
