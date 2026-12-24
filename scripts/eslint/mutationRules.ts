// ESLint rules keeping backend mutation services locked before updates/deletes and routes aligned to PUT + PATCH /:id/<part>.
import type { Rule } from 'eslint';

const LOCK_BEFORE_WRITE_MESSAGE =
  'Lock the target row with lockRow() or a lock<Domain>() helper inside transaction() before calling write(..., id) or deleteRow().';
const NO_ROOT_PATCH_MESSAGE =
  'Use PUT /:id for full-record edits and PATCH /:id/<part> (for example /:id/placement or /:id/status) for partial updates.';

const ROOT_PARAM_PATH = /^\/:[^/]+$/;
const LOCK_HELPER_NAME = /^(?:lockRow|lock[A-Z]\w*)$/;

interface CallNode {
  type: 'CallExpression';
  callee: {
    type?: string;
    name?: string;
    object?: { name?: string };
    property?: { name?: string };
  };
  arguments: Array<{ type?: string; value?: unknown }>;
  range?: [number, number];
}

/**
 * Checks whether a call expression is `lockRow(...)` or a `lock<Domain>(...)` helper.
 * @example isLockCall(node) // true for lockHours(trx, id, user)
 */
function isLockCall(node: CallNode): boolean {
  return node.callee.type === 'Identifier'
    && typeof node.callee.name === 'string'
    && LOCK_HELPER_NAME.test(node.callee.name);
}

/**
 * Checks whether a call expression is a `write(trx, table, values, id)` update/save or `deleteRow(...)`.
 * @example isLockedMutationCall(node) // true for deleteRow(trx, table, id)
 */
function isLockedMutationCall(node: CallNode): boolean {
  if (node.callee.type !== 'Identifier') return false;
  if (node.callee.name === 'deleteRow') return true;
  return node.callee.name === 'write' && node.arguments.length >= 4;
}

/**
 * Ensures every 4-arg `write(..., id)` and `deleteRow(...)` inside a `transaction()` callback
 * is preceded by a `lockRow()` or `lock<Domain>()` call in that same callback.
 */
export const lockBeforeWrite: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require lockRow() or lock<Domain>() before write(..., id) and deleteRow() inside transaction().' },
    schema: [],
  },
  create(context) {
    const callbackStack: Array<{ firstLockStart: number | null }> = [];

    const isTransactionCallback = (node: Rule.Node): boolean => {
      const parent = node.parent as unknown as CallNode | undefined;
      return parent?.type === 'CallExpression'
        && parent.callee.type === 'Identifier'
        && parent.callee.name === 'transaction'
        && parent.arguments[1] === node;
    };

    const enterCallback = (node: Rule.Node) => {
      if (isTransactionCallback(node)) callbackStack.push({ firstLockStart: null });
    };
    const exitCallback = (node: Rule.Node) => {
      if (isTransactionCallback(node)) callbackStack.pop();
    };

    return {
      ArrowFunctionExpression: enterCallback,
      'ArrowFunctionExpression:exit': exitCallback,
      FunctionExpression: enterCallback,
      'FunctionExpression:exit': exitCallback,
      CallExpression(node: Rule.Node) {
        const frame = callbackStack.at(-1);
        if (!frame) return;

        const call = node as unknown as CallNode;
        const start = call.range?.[0] ?? 0;

        if (isLockCall(call)) {
          frame.firstLockStart = frame.firstLockStart === null
            ? start
            : Math.min(frame.firstLockStart, start);
          return;
        }

        if (isLockedMutationCall(call) && (frame.firstLockStart === null || frame.firstLockStart >= start)) {
          context.report({ node, message: LOCK_BEFORE_WRITE_MESSAGE });
        }
      },
    };
  },
};

/**
 * Rejects root single-record `app.patch('/:id', ...)` routes so full edits stay on `PUT /:id`
 * and partial edits live under `PATCH /:id/<part>`.
 */
export const noRootPatchRoute: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Use PUT /:id for full-record edits and PATCH /:id/<part> for partial updates.' },
    schema: [],
  },
  create(context) {
    return {
      'CallExpression[callee.type="MemberExpression"][callee.object.name="app"][callee.property.name="patch"]'(node: Rule.Node) {
        const call = node as unknown as CallNode;
        const pathArg = call.arguments[0];
        if (pathArg?.type === 'Literal' && typeof pathArg.value === 'string' && ROOT_PARAM_PATH.test(pathArg.value)) {
          context.report({ node, message: NO_ROOT_PATCH_MESSAGE });
        }
      },
    };
  },
};
