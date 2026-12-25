// ESLint rule keeping form modal hook return keys in the scaffolded shape.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { repositoryPath } from '../../helpers.ts';
import {
  BANNED_FORM_MODAL_HOOK_KEY,
  FORM_MODAL_HOOK_FILE,
  MODAL_SCAFFOLD_COMMAND,
} from '../../../scaffold/frontend/components/modal.ts';

/** Reports keys a form modal hook (a modal hook that calls useForm) returns outside the scaffolded shape. */
export const formModalHook: TSESLint.RuleModule<'noUseMutation' | 'bannedKey', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep form modal hook return keys in the scaffolded shape.' },
    schema: [],
    messages: {
      noUseMutation: `Modal handles submission. Expose validated form input from this hook (${MODAL_SCAFFOLD_COMMAND}).`,
      bannedKey: `Form modal hooks do not return {{key}}; expose field selectors and a validated submit handler (${MODAL_SCAFFOLD_COMMAND}).`,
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
          if (BANNED_FORM_MODAL_HOOK_KEY.test(key.name)) {
            context.report({
              node: key,
              messageId: 'bannedKey',
              data: { key: key.name },
            });
          }
        }
      },
    };
  },
};
