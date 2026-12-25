// ESLint rule enforcing on-demand modal opening and the shared Modal lifecycle boundary.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { repositoryPath } from '../../helpers.ts';
import {
  CALLER_MODAL_PROPS,
  MODAL_COMPONENT_IMPORT,
  MODAL_SCAFFOLD_COMMAND,
  SHARED_MODAL_IMPORT,
} from '../../../scaffold/frontend/components/modal.ts';

/** Enforces on-demand opening at call sites and the shared Modal's lifecycle boundary. */
export const modalOpening: TSESLint.RuleModule<'useOpenModal' | 'sharedModalProps', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Open dialog instances through useOpenModal and give the shared Modal its content and submit action.' },
    schema: [],
    messages: {
      useOpenModal: `Open the modal with useOpenModal() and supply the opening data in the action (${MODAL_SCAFFOLD_COMMAND}).`,
      sharedModalProps: `The shared Modal owns opening, closing, and submission state (${MODAL_SCAFFOLD_COMMAND}).`,
    },
  },
  defaultOptions: [],
  create(context) {
    const imports = new Map<string, string>();
    const openingElements: TSESTree.JSXOpeningElement[] = [];
    const filename = repositoryPath(context.filename);

    return {
      ImportDeclaration(node) {
        const source = String(node.source.value);
        const defaultImport = node.specifiers.find(specifier => specifier.type === 'ImportDefaultSpecifier');
        if (node.importKind !== 'type' && defaultImport && MODAL_COMPONENT_IMPORT.test(source)) {
          imports.set(defaultImport.local.name, source);
        }
      },
      JSXOpeningElement(node) {
        if (node.name.type === 'JSXIdentifier') openingElements.push(node);
      },
      'Program:exit'() {
        for (const element of openingElements) {
          if (element.name.type !== 'JSXIdentifier') continue;
          const source = imports.get(element.name.name);
          if (!source) continue;
          if (filename === 'frontend/src/auth/reauth/ReAuthProvider.tsx' && /\/ReLoginModal(?:\.tsx)?$/.test(source)) continue;

          const isDefinition = context.sourceCode.getAncestors(element).some(ancestor =>
            ancestor.type === 'FunctionDeclaration' && /Modal$/.test(ancestor.id?.name ?? ''),
          );
          if (!isDefinition) {
            context.report({
              node: element.name,
              messageId: 'useOpenModal',
            });
          }

          if (!SHARED_MODAL_IMPORT.test(source)) continue;
          for (const attribute of element.attributes) {
            if (
              attribute.type === 'JSXAttribute'
              && attribute.name.type === 'JSXIdentifier'
              && CALLER_MODAL_PROPS.has(attribute.name.name)
            ) {
              context.report({
                node: attribute.name,
                messageId: 'sharedModalProps',
              });
            }
          }
        }
      },
    };
  },
};
