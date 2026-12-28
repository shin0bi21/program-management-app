// ESLint rule keeping frontend API adapters typed explicitly from shared backend contracts.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { FRONTEND_API_ADAPTER } from '../../../architecture/frontend.ts';
import { repositoryPath } from '../../helpers.ts';

const API_CLIENT_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);

type ExportedFunctionNode =
  | TSESTree.FunctionDeclaration
  | TSESTree.TSDeclareFunction;

/**
 * Enforces deterministic contract boundaries inside frontend API adapters (`api/*.api.ts`):
 * - Adapters declare no local interfaces or inline object-literal response shapes.
 * - Exported adapter functions annotate explicit boundary return types.
 */
export const frontendApiAdapters: TSESLint.RuleModule<'contractTypes' | 'explicitReturn', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep frontend API adapters typed explicitly from shared backend contracts.' },
    schema: [],
    messages: {
      contractTypes: 'Declare API request, filter, and response types in backend contracts/*.schemas.ts instead of frontend API adapters (docs/coding-standards/typescript-contracts.md).',
      explicitReturn: 'Declare an explicit return type on exported API adapter functions, such as Promise<Record> or void (docs/coding-standards/typescript-contracts.md).',
    },
  },
  defaultOptions: [],
  create(context) {
    if (!FRONTEND_API_ADAPTER.test(repositoryPath(context.filename))) return {};

    const checkFunctionReturn = (
      node: ExportedFunctionNode | TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression,
      reportNode: TSESTree.Node,
    ) => {
      if (!node.returnType) {
        context.report({ node: reportNode, messageId: 'explicitReturn' });
        return;
      }
      const literal = findTypeLiteral(node.returnType.typeAnnotation);
      if (literal) context.report({ node: literal, messageId: 'contractTypes' });
    };

    return {
      TSInterfaceDeclaration(node) {
        context.report({ node: node.id, messageId: 'contractTypes' });
      },
      ':matches(ExportNamedDeclaration, ExportDefaultDeclaration) > :matches(FunctionDeclaration, TSDeclareFunction)'(
        node: ExportedFunctionNode,
      ) {
        checkFunctionReturn(node, node.id ?? node);
      },
      'ExportNamedDeclaration > VariableDeclaration > VariableDeclarator'(node: TSESTree.VariableDeclarator) {
        if (node.init?.type === 'ArrowFunctionExpression' || node.init?.type === 'FunctionExpression') {
          checkFunctionReturn(node.init, node.id);
        }
      },
      CallExpression(node) {
        if (!isApiClientJsonCall(node) || !node.typeArguments) return;
        for (const param of node.typeArguments.params) {
          const literal = findTypeLiteral(param);
          if (literal) context.report({ node: literal, messageId: 'contractTypes' });
        }
      },
    };
  },
};

function isApiClientJsonCall(call: TSESTree.CallExpression): boolean {
  return (
    call.callee.type === 'MemberExpression'
    && !call.callee.computed
    && call.callee.object.type === 'Identifier'
    && call.callee.object.name === 'apiClient'
    && call.callee.property.type === 'Identifier'
    && API_CLIENT_METHODS.has(call.callee.property.name)
  );
}

function findTypeLiteral(typeNode: TSESTree.TypeNode): TSESTree.TSTypeLiteral | undefined {
  if (typeNode.type === 'TSTypeLiteral') return typeNode;
  if (typeNode.type === 'TSArrayType') return findTypeLiteral(typeNode.elementType);
  if (typeNode.type === 'TSUnionType' || typeNode.type === 'TSIntersectionType') {
    for (const member of typeNode.types) {
      const found = findTypeLiteral(member);
      if (found) return found;
    }
  }
  if (typeNode.type === 'TSTypeReference' && typeNode.typeArguments) {
    for (const param of typeNode.typeArguments.params) {
      const found = findTypeLiteral(param);
      if (found) return found;
    }
  }
  return undefined;
}
