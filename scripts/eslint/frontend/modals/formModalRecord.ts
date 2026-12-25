// ESLint rule keeping mode-only add/edit modal targets private to their opening owner.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { repositoryPath } from '../../helpers.ts';
import {
  FORM_MODAL_HOOK_FILE,
  FORM_MODAL_VIEW_FILE,
  MODAL_SCAFFOLD_COMMAND,
} from '../../../scaffold/frontend/components/modal.ts';

/** Keeps a mode-only add/edit union inside the opening owner. */
export const formModalRecord: TSESLint.RuleModule<'privateTarget', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Pass the saved record directly to simple add/edit forms.' },
    schema: [],
    messages: {
      privateTarget: `Keep this add/edit target private to the opening owner. Pass the optional saved record to the modal form (${MODAL_SCAFFOLD_COMMAND}).`,
    },
  },
  defaultOptions: [],
  create(context) {
    const filename = repositoryPath(context.filename);
    const selectors = [
      'ExportNamedDeclaration > TSTypeAliasDeclaration[id.name=/(?:Modal|Form)Target$/] > TSUnionType[types.length=2]',
    ];
    if (FORM_MODAL_HOOK_FILE.test(filename) || FORM_MODAL_VIEW_FILE.test(filename)) {
      selectors.push('TSPropertySignature[key.name="target"] > TSTypeAnnotation > TSUnionType[types.length=2]');
    }

    return {
      [selectors.join(', ')](node: TSESTree.TSUnionType) {
        const add = node.types.find(type => modalTargetMode(type) === 'add');
        const edit = node.types.find(type => modalTargetMode(type) === 'edit');
        if (
          add?.type === 'TSTypeLiteral' && add.members.length === 1
          && edit?.type === 'TSTypeLiteral' && edit.members.length === 2
        ) {
          context.report({ node, messageId: 'privateTarget' });
        }
      },
    };
  },
};

/**
 * Reads the discriminant of an inline modal target branch.
 * @example modalTargetMode(branch) // 'edit' for { mode: 'edit'; program: Program }
 */
function modalTargetMode(branch: TSESTree.TypeNode): unknown {
  if (branch.type !== 'TSTypeLiteral') return undefined;
  const mode = branch.members.find(
    (member): member is TSESTree.TSPropertySignature => (
      member.type === 'TSPropertySignature'
      && member.key.type === 'Identifier'
      && member.key.name === 'mode'
    ),
  );
  const annotation = mode?.typeAnnotation?.typeAnnotation;
  return annotation?.type === 'TSLiteralType' && annotation.literal.type === 'Literal'
    ? annotation.literal.value
    : undefined;
}
