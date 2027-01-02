// ESLint rule keeping backend mutation services locked before updates and deletes.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { isFunctionNode, type FunctionNode } from '../../helpers.ts';
import {
  DELETE_ROW_HELPER,
  LOCK_ROW_HELPER,
  UPDATE_ROW_HELPER,
} from '../../../architecture/backend.ts';

const LOCK_DOMAIN_NAME = /^lock[A-Z]\w*$/;
const LOCK_HELPER_NAME = new RegExp(`^(?:${LOCK_ROW_HELPER}|lock[A-Z]\\w*)$`);
const LOCK_TARGET_ARG = { lockRow: 2, lockDomain: 1 } as const;
const MUTATION_CALLS = {
  [UPDATE_ROW_HELPER]: { minArgs: 4, targetArg: 3 },
  [DELETE_ROW_HELPER]: { minArgs: 3, targetArg: 2 },
} as const;
const MUTATION_SCAFFOLD_COMMAND = 'npm run scaffold:backend -- mutation <save|update|delete> <table>';

type LockMap = Map<string, 'always' | 'whenDefined'>;

interface TxFrame {
  fn: TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;
  locked: LockMap;
  branches: LockMap[];
}

/** Returns true when `node` introduces an isolated lock-state branch inside a transaction callback. @example isBranch(stmt) */
function isBranch(node: TSESTree.Statement): boolean {
  const { parent } = node;
  if (!parent) return false;
  if (parent.type === 'IfStatement') return parent.consequent === node || parent.alternate === node;
  if (parent.type === 'TryStatement') return parent.block === node || parent.finalizer === node;
  if (parent.type === 'CatchClause') return parent.body === node;
  return parent.type === 'BlockStatement' && node.type === 'BlockStatement';
}

/** Returns the second parameter's name if `fn` is a `lock<Domain>` helper. @example getLockHelperParam(fn) */
function getLockHelperParam(fn: FunctionNode): { idParam: string | null } | undefined {
  let name: string | undefined;
  if (fn.type === 'FunctionDeclaration') {
    name = fn.id?.name;
  } else if (fn.parent?.type === 'VariableDeclarator' && fn.parent.id.type === 'Identifier') {
    name = fn.parent.id.name;
  }

  if (!name || name === LOCK_ROW_HELPER || !LOCK_DOMAIN_NAME.test(name)) return undefined;
  return { idParam: fn.params[1]?.type === 'Identifier' ? fn.params[1].name : null };
}

/** Returns a simple target key like `id` or `previous.id` for matching locks to mutations. @example getTargetKey(node) */
function getTargetKey(node: TSESTree.Node | null | undefined): string | null {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (
    node.type === 'MemberExpression'
    && !node.computed
    && node.object.type === 'Identifier'
    && node.property.type === 'Identifier'
  ) {
    return `${node.object.name}.${node.property.name}`;
  }
  return null;
}

/** Returns the ID tested by the save scaffold's defined/undefined check. */
function getTestedId(test: TSESTree.Expression, operator: '===' | '!=='): string | undefined {
  if (test.type === 'BinaryExpression' && test.operator === operator
    && test.left.type === 'Identifier' && test.right.type === 'Identifier' && test.right.name === 'undefined') {
    return test.left.name;
  }
  return undefined;
}

/** Checks whether the write is in the branch where its target ID is defined. */
function isDefinedBranch(node: TSESTree.Node, target: string): boolean {
  for (let child = node; child.parent; child = child.parent) {
    const parent = child.parent;
    if (isFunctionNode(parent)) break;
    if (parent.type !== 'ConditionalExpression' && parent.type !== 'IfStatement') continue;
    if (child === parent.consequent && getTestedId(parent.test, '!==') === target) return true;
    if (child === parent.alternate && getTestedId(parent.test, '===') === target) return true;
  }
  return false;
}

/** Returns the locked target key from an awaited `lockRow(trx, table, id, ...)` or `lock<Domain>(trx, id, ...)`. @example getLockTarget(expr) */
function getLockTarget(expr: TSESTree.Expression | null | undefined): string | null {
  if (expr?.type !== 'AwaitExpression') return null;
  const call = expr.argument;
  if (call.type !== 'CallExpression' || call.callee.type !== 'Identifier') return null;
  if (!LOCK_HELPER_NAME.test(call.callee.name)) return null;

  return call.callee.name === LOCK_ROW_HELPER
    ? getTargetKey(call.arguments[LOCK_TARGET_ARG.lockRow])
    : getTargetKey(call.arguments[LOCK_TARGET_ARG.lockDomain]);
}

/** Drops a target key (and `<binding>.*` keys derived from a binding name). @example dropTarget('previous', locked) */
function dropTarget(target: string, locked: LockMap): void {
  locked.delete(target);
  if (target.includes('.')) return;
  for (const key of locked.keys()) {
    if (key.startsWith(`${target}.`)) locked.delete(key);
  }
}

/** Records a locked target (and `<binding>.id`) from an awaited lock expression. @example recordLock(binding, expr, locked) */
function recordLock(
  bindingName: string | undefined,
  expr: TSESTree.Expression | null | undefined,
  locked: LockMap,
): void {
  const target = getLockTarget(expr);
  if (!target) return;
  if (bindingName !== target) locked.set(target, 'always');
  if (bindingName) locked.set(`${bindingName}.id`, 'always');
}

/**
 * Enforces one standard locking flow inside `transaction()` callbacks:
 * each `updateRow(..., id)` or `deleteRow(..., id)` must follow an awaited lock for that target
 * (or `if (id !== undefined) await lock...(..., id)` for a guarded `updateRow`) in the same callback body.
 * Also requires `lock<Domain>` helpers to take the locked row's ID as their second parameter.
 */
export const lockBeforeWrite: TSESLint.RuleModule<'lockBeforeWrite' | 'lockParamOrder', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Require an awaited lockRow() or lock<Domain>() before updateRow(..., id) and deleteRow() inside transaction().' },
    schema: [],
    messages: {
      lockBeforeWrite:
        `Await a lock for this target row with lockRow() or a lock<Domain>() helper before calling updateRow(..., id) or deleteRow() inside transaction(). When the lock only runs on edit, guard both the lock and updateRow() with "id !== undefined" (${MUTATION_SCAFFOLD_COMMAND}).`,
      lockParamOrder:
        `Keep the locked row ID as the second parameter of lock<Domain>(trx, id, ...rest) and pass that parameter to lockRow() or the returned lock<Domain>() (${MUTATION_SCAFFOLD_COMMAND}).`,
    },
  },
  defaultOptions: [],
  create(context) {
    const txStack: TxFrame[] = [];

    const activeTx = (node: TSESTree.Node): TxFrame | undefined => {
      const frame = txStack.at(-1);
      if (!frame) return undefined;
      return context.sourceCode.getAncestors(node).findLast(isFunctionNode) === frame.fn
        ? frame
        : undefined;
    };

    const checkHelperIdArg = (call: TSESTree.CallExpression) => {
      if (call.callee.type !== 'Identifier') return;
      const fn = context.sourceCode.getAncestors(call).findLast(isFunctionNode);
      const helper = fn ? getLockHelperParam(fn) : undefined;
      if (!helper) return;
      const arg = call.arguments[call.callee.name === LOCK_ROW_HELPER ? LOCK_TARGET_ARG.lockRow : LOCK_TARGET_ARG.lockDomain];
      if (!helper.idParam || arg?.type !== 'Identifier' || arg.name !== helper.idParam) {
        context.report({ node: call, messageId: 'lockParamOrder' });
      }
    };

    const txCallbackSelector = 'CallExpression[callee.name="transaction"] > :matches(ArrowFunctionExpression, FunctionExpression)';

    return {
      [txCallbackSelector](node: TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression) {
        if (node.parent?.type === 'CallExpression' && node.parent.arguments[1] === node) {
          txStack.push({ fn: node, locked: new Map(), branches: [] });
        }
      },
      [`${txCallbackSelector}:exit`](node: TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression) {
        if (txStack.at(-1)?.fn === node) txStack.pop();
      },
      ':statement'(node: TSESTree.Statement) {
        const frame = activeTx(node);
        if (frame && isBranch(node)) frame.branches.push(new Map(frame.locked));
      },
      ':statement:exit'(node: TSESTree.Statement) {
        const frame = activeTx(node);
        if (!frame || !isBranch(node)) return;

        const branchLocked = frame.locked;
        const base = frame.branches.pop();
        if (!base) return;
        frame.locked = base;

        // A lock taken only on edit applies to the matching edit branch later in this save.
        const { parent } = node;
        if (parent?.type === 'IfStatement' && parent.consequent === node && !parent.alternate) {
          const id = getTestedId(parent.test, '!==');
          if (id && branchLocked.get(id) === 'always' && !base.has(id)) base.set(id, 'whenDefined');
        }
      },
      [`CallExpression[callee.name=/^(?:${UPDATE_ROW_HELPER}|${DELETE_ROW_HELPER})$/]`](node: TSESTree.CallExpression) {
        const frame = activeTx(node);
        if (!frame || node.callee.type !== 'Identifier') return;

        const isDelete = node.callee.name === DELETE_ROW_HELPER;
        const spec = isDelete ? MUTATION_CALLS[DELETE_ROW_HELPER] : MUTATION_CALLS[UPDATE_ROW_HELPER];
        const targetArg = node.arguments.length >= spec.minArgs ? node.arguments[spec.targetArg] : undefined;
        if (!targetArg) return;

        const targetKey = getTargetKey(targetArg);
        const lockKind = targetKey ? frame.locked.get(targetKey) : undefined;
        const allowed = lockKind === 'always'
          || (!isDelete && lockKind === 'whenDefined' && targetKey && isDefinedBranch(node, targetKey));
        if (!allowed) context.report({ node, messageId: 'lockBeforeWrite' });
      },
      'ExpressionStatement > AwaitExpression'(node: TSESTree.AwaitExpression) {
        const frame = activeTx(node);
        if (frame) recordLock(undefined, node, frame.locked);
      },
      'VariableDeclarator:exit'(node: TSESTree.VariableDeclarator) {
        const frame = activeTx(node);
        if (frame) recordLock(node.id.type === 'Identifier' ? node.id.name : undefined, node.init, frame.locked);
      },
      'AssignmentExpression:exit'(node: TSESTree.AssignmentExpression) {
        const frame = activeTx(node);
        if (!frame) return;
        const target = getTargetKey(node.left);
        if (target) dropTarget(target, frame.locked);
        if (node.left.type === 'Identifier') recordLock(node.left.name, node.right, frame.locked);
      },
      'UpdateExpression:exit'(node: TSESTree.UpdateExpression) {
        const frame = activeTx(node);
        if (!frame) return;
        const target = getTargetKey(node.argument);
        if (target) dropTarget(target, frame.locked);
      },
      [`CallExpression[callee.name="${LOCK_ROW_HELPER}"]`]: checkHelperIdArg,
      'ReturnStatement > CallExpression[callee.name=/^lock[A-Z]\\w*$/]:not([callee.name="lockRow"])': checkHelperIdArg,
      'ReturnStatement > AwaitExpression > CallExpression[callee.name=/^lock[A-Z]\\w*$/]:not([callee.name="lockRow"])': checkHelperIdArg,
      'ArrowFunctionExpression > CallExpression[callee.name=/^lock[A-Z]\\w*$/]:not([callee.name="lockRow"])': checkHelperIdArg,
      'ArrowFunctionExpression > AwaitExpression > CallExpression[callee.name=/^lock[A-Z]\\w*$/]:not([callee.name="lockRow"])': checkHelperIdArg,
    };
  },
};
