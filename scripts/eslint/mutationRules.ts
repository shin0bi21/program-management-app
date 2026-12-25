// ESLint rule keeping backend mutation services locked before updates and deletes.
import type { Rule } from 'eslint';

const LOCK_BEFORE_WRITE_MESSAGE =
  'Lock this target row with lockRow() or a lock<Domain>() helper before calling setRow(..., id) or deleteRow() inside transaction().';
const DELETE_NO_CONTENT_MESSAGE =
  'DELETE routes must respond with return reply.code(204).send() and no body.';

const LOCK_HELPER_NAME = /^(?:lockRow|lock[A-Z]\w*)$/;

interface AstNode {
  type: string;
  name?: string;
  value?: unknown;
  operator?: string;
  object?: AstNode;
  property?: AstNode;
  callee?: AstNode;
  arguments?: AstNode[];
  argument?: AstNode;
  left?: AstNode;
  right?: AstNode;
  id?: AstNode | null;
  init?: AstNode | null;
  expression?: AstNode;
  test?: AstNode;
  consequent?: AstNode;
  alternate?: AstNode | null;
  body?: AstNode | AstNode[];
  declarations?: AstNode[];
  block?: AstNode;
  handler?: AstNode | null;
  finalizer?: AstNode | null;
  cases?: AstNode[];
  parent?: AstNode;
}

/** Returns a simple target key like `id` or `previous.id` for matching locks to mutations. @example getTargetKey(node) */
function getTargetKey(node: AstNode | null | undefined): string | null {
  if (!node) return null;
  if (node.type === 'Identifier' && node.name) return node.name;
  if (
    node.type === 'MemberExpression'
    && node.object?.type === 'Identifier' && node.object.name
    && node.property?.type === 'Identifier' && node.property.name
  ) {
    return `${node.object.name}.${node.property.name}`;
  }
  return null;
}

/** Returns the target ID checked by `if (id)` or `if (id !== undefined)`. @example getGuardedId(test) */
function getGuardedId(test: AstNode | undefined): string | null {
  if (!test) return null;
  if (test.type === 'Identifier' && test.name) return test.name;
  if (test.type === 'BinaryExpression' && (test.operator === '!==' || test.operator === '!=')) {
    const isUndefinedOrNull = (n: AstNode | undefined) => (
      (n?.type === 'Identifier' && n.name === 'undefined')
      || (n?.type === 'Literal' && n.value === null)
    );
    if (isUndefinedOrNull(test.right) && test.left?.type === 'Identifier' && test.left.name) return test.left.name;
    if (isUndefinedOrNull(test.left) && test.right?.type === 'Identifier' && test.right.name) return test.right.name;
  }
  return null;
}

/** Returns the locked target keys from an awaited `lockRow(...)` or `lock<Domain>(...)` call. @example getLockTargets(expr) */
function getLockTargets(expr: AstNode | null | undefined): string[] {
  const awaited = expr?.type === 'AwaitExpression' ? expr.argument : expr;
  if (awaited?.type !== 'CallExpression' || awaited.callee?.type !== 'Identifier') return [];
  const name = awaited.callee.name;
  if (typeof name !== 'string' || !LOCK_HELPER_NAME.test(name)) return [];

  const args = awaited.arguments ?? [];
  if (name === 'lockRow') {
    const target = getTargetKey(args[2]);
    return target ? [target] : [];
  }

  return args.slice(1).map(getTargetKey).filter((key): key is string => key !== null);
}

/** Records lock targets (and `<binding>.id` for assigned `lockRow`/`lock<Domain>` results) from one statement. @example collectLockTargets(stmt, locked) */
function collectLockTargets(stmt: AstNode, locked: Set<string>): void {
  const record = (bindingName: string | undefined, expr: AstNode | null | undefined) => {
    const targets = getLockTargets(expr);
    if (!targets.length) return;
    for (const target of targets) locked.add(target);
    if (bindingName) locked.add(`${bindingName}.id`);
  };

  if (stmt.type === 'ExpressionStatement') {
    const expr = stmt.expression;
    if (expr?.type === 'AssignmentExpression' && expr.left?.type === 'Identifier') {
      record(expr.left.name, expr.right);
      return;
    }
    record(undefined, expr);
    return;
  }

  if (stmt.type === 'VariableDeclaration') {
    for (const decl of stmt.declarations ?? []) {
      record(decl.id?.type === 'Identifier' ? decl.id.name : undefined, decl.init);
    }
  }
}

/** Extracts the target ID node from `setRow(trx, table, values, id)` or `deleteRow(trx, table, id)`. @example getMutationTarget(call) */
function getMutationTarget(call: AstNode): AstNode | null {
  if (call.callee?.type !== 'Identifier') return null;
  const args = call.arguments ?? [];
  if (call.callee.name === 'deleteRow' && args.length >= 3) return args[2];
  if (call.callee.name === 'setRow' && args.length >= 4) return args[3];
  return null;
}

/**
 * Enforces one standard locking flow inside `transaction()` callbacks:
 * each `setRow(..., id)` or `deleteRow(..., id)` must follow an unconditional lock for that target
 * (or `if (id) ... lock...(..., id)` for shared create/edit paths) in the same callback body.
 * Locks inside unrelated branches, `else` blocks, or nested functions do not satisfy the check.
 */
export const lockBeforeWrite: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require a matching lockRow() or lock<Domain>() before setRow(..., id) and deleteRow() inside transaction().' },
    schema: [],
  },
  create(context) {
    const reportMutationsInExpr = (node: AstNode | null | undefined, locked: Set<string>): void => {
      if (!node || typeof node !== 'object') return;
      if (
        node.type === 'ArrowFunctionExpression'
        || node.type === 'FunctionExpression'
        || node.type === 'FunctionDeclaration'
      ) {
        return;
      }

      if (node.type === 'CallExpression') {
        const targetNode = getMutationTarget(node);
        if (targetNode) {
          const targetKey = getTargetKey(targetNode);
          if (!targetKey || !locked.has(targetKey)) {
            context.report({ node: node as unknown as Rule.Node, message: LOCK_BEFORE_WRITE_MESSAGE });
          }
        }
      }

      for (const [key, value] of Object.entries(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range') continue;
        if (Array.isArray(value)) {
          for (const item of value) {
            if (item && typeof item === 'object' && 'type' in item) reportMutationsInExpr(item as AstNode, locked);
          }
        } else if (value && typeof value === 'object' && 'type' in value) {
          reportMutationsInExpr(value as AstNode, locked);
        }
      }
    };

    const checkStatements = (stmts: AstNode[], locked: Set<string>): void => {
      for (const stmt of stmts) {
        if (stmt.type === 'BlockStatement' && Array.isArray(stmt.body)) {
          checkStatements(stmt.body, new Set(locked));
          continue;
        }

        if (stmt.type === 'IfStatement') {
          reportMutationsInExpr(stmt.test, locked);
          const guardedId = getGuardedId(stmt.test);
          const consequentLocked = new Set(locked);

          if (stmt.consequent) {
            if (stmt.consequent.type === 'BlockStatement' && Array.isArray(stmt.consequent.body)) {
              checkStatements(stmt.consequent.body, consequentLocked);
            } else {
              checkStatements([stmt.consequent], consequentLocked);
            }
          }

          // Only propagate `if (id) ... lock(..., id)` when the guard matches that exact target and there is no `else`.
          if (guardedId && !stmt.alternate && consequentLocked.has(guardedId)) {
            for (const key of consequentLocked) {
              if (key === guardedId || key.endsWith('.id')) locked.add(key);
            }
          }

          if (stmt.alternate) {
            const alternateLocked = new Set(locked);
            if (stmt.alternate.type === 'BlockStatement' && Array.isArray(stmt.alternate.body)) {
              checkStatements(stmt.alternate.body, alternateLocked);
            } else {
              checkStatements([stmt.alternate], alternateLocked);
            }
          }
          continue;
        }

        if (stmt.type === 'TryStatement') {
          if (stmt.block?.type === 'BlockStatement' && Array.isArray(stmt.block.body)) {
            checkStatements(stmt.block.body, new Set(locked));
          }
          if (stmt.handler?.body && !Array.isArray(stmt.handler.body) && Array.isArray(stmt.handler.body.body)) {
            checkStatements(stmt.handler.body.body, new Set(locked));
          }
          if (stmt.finalizer?.type === 'BlockStatement' && Array.isArray(stmt.finalizer.body)) {
            checkStatements(stmt.finalizer.body, new Set(locked));
          }
          continue;
        }

        if (stmt.type === 'FunctionDeclaration') continue;

        reportMutationsInExpr(stmt, locked);
        collectLockTargets(stmt, locked);
      }
    };

    const checkCallback = (node: Rule.Node) => {
      const ast = node as unknown as AstNode;
      const parent = ast.parent;
      const isTransactionCallback = parent?.type === 'CallExpression'
        && parent.callee?.type === 'Identifier'
        && parent.callee.name === 'transaction'
        && parent.arguments?.[1] === ast;
      if (!isTransactionCallback) return;

      const locked = new Set<string>();
      if (ast.body && !Array.isArray(ast.body) && ast.body.type === 'BlockStatement' && Array.isArray(ast.body.body)) {
        checkStatements(ast.body.body, locked);
      } else if (ast.body && !Array.isArray(ast.body)) {
        reportMutationsInExpr(ast.body, locked);
      }
    };

    return {
      ArrowFunctionExpression: checkCallback,
      FunctionExpression: checkCallback,
    };
  },
};

/** Returns true when `expr` is `reply.code(204).send()` with no payload arguments. @example isNoContentSend(expr) */
function isNoContentSend(expr: AstNode | null | undefined): boolean {
  if (expr?.type !== 'CallExpression' || (expr.arguments?.length ?? 0) !== 0) return false;
  const sendCallee = expr.callee;
  if (sendCallee?.type !== 'MemberExpression' || sendCallee.property?.name !== 'send') return false;
  const codeCall = sendCallee.object;
  if (codeCall?.type !== 'CallExpression' || codeCall.arguments?.length !== 1) return false;
  const [statusArg] = codeCall.arguments;
  if (statusArg?.type !== 'Literal' || statusArg.value !== 204) return false;
  const codeCallee = codeCall.callee;
  return codeCallee?.type === 'MemberExpression'
    && codeCallee.object?.type === 'Identifier'
    && codeCallee.object.name === 'reply'
    && codeCallee.property?.name === 'code';
}

/**
 * Enforces that every `app.delete()` route handler returns `reply.code(204).send()` with no body.
 */
export const deleteReturnsNoContent: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require DELETE route handlers to return reply.code(204).send() with no body.' },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const ast = node as unknown as AstNode;
        const isDeleteRoute = ast.callee?.type === 'MemberExpression'
          && ast.callee.object?.type === 'Identifier'
          && ast.callee.object.name === 'app'
          && ast.callee.property?.name === 'delete';
        if (!isDeleteRoute) return;

        const handler = ast.arguments?.at(-1);
        if (
          !handler
          || (handler.type !== 'ArrowFunctionExpression' && handler.type !== 'FunctionExpression')
        ) {
          context.report({ node, message: DELETE_NO_CONTENT_MESSAGE });
          return;
        }

        if (handler.body && !Array.isArray(handler.body) && handler.body.type === 'BlockStatement' && Array.isArray(handler.body.body)) {
          const last = handler.body.body.at(-1);
          if (last?.type === 'ReturnStatement' && isNoContentSend(last.argument)) return;
        }

        context.report({ node: handler as unknown as Rule.Node, message: DELETE_NO_CONTENT_MESSAGE });
      },
    };
  },
};
