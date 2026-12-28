// ESLint rule enforcing preValidation hook ordering, rate limiters, and schemas on Fastify routes.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

const ROUTE_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const PERMISSION_HELPERS = new Set(['requirePermission', 'requireAnyPermission']);

/**
 * Enforces the backend route contract from docs/backend/04-routes.md:
 * - Every `app.{get,post,put,patch,delete}` call supplies an options object with `preValidation`.
 * - `preValidation` ends with an `app.limits.<tier>` rate limiter, and `authenticate` precedes permission checks.
 * - Non-`delete` routes declare a `schema` option.
 */
export const backendRouteGuards: TSESLint.RuleModule<'missingOptions' | 'invalidPreValidation' | 'missingSchema', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Require preValidation hook ordering, rate limiters, and schemas on backend routes.' },
    schema: [],
    messages: {
      missingOptions: 'Declare route options with preValidation (and schema on non-DELETE routes) on every app.<method>() handler (docs/backend/04-routes.md).',
      invalidPreValidation: 'Order preValidation as [authenticate, require*Permission(...), app.limits.<tier>] (or [app.limits.<tier>] on public routes) so rate limits and auth run before validation (docs/backend/04-routes.md).',
      missingSchema: 'Declare a route schema on every non-DELETE endpoint (docs/backend/04-routes.md).',
    },
  },
  defaultOptions: [],
  create(context) {
    const hookArrays = new Map<string, TSESTree.ArrayExpression>();

    return {
      'VariableDeclaration[kind="const"] > VariableDeclarator'(node: TSESTree.VariableDeclarator) {
        if (node.id.type === 'Identifier' && node.init?.type === 'ArrayExpression') {
          hookArrays.set(node.id.name, node.init);
        }
      },
      CallExpression(node) {
        const method = getAppRouteMethod(node);
        if (!method) return;

        if (node.arguments.length < 3 || node.arguments[1]?.type !== 'ObjectExpression') {
          context.report({ node, messageId: 'missingOptions' });
          return;
        }

        const options = node.arguments[1];
        const preValidationProp = findObjectProperty(options, 'preValidation');
        if (!preValidationProp) {
          context.report({ node: options, messageId: 'invalidPreValidation' });
        } else {
          const array = resolveHookArray(preValidationProp.value, hookArrays);
          if (!array || !isValidPreValidationOrder(array)) {
            context.report({ node: preValidationProp.value, messageId: 'invalidPreValidation' });
          }
        }

        if (method !== 'delete' && !findObjectProperty(options, 'schema')) {
          context.report({ node: options, messageId: 'missingSchema' });
        }
      },
    };
  },
};

/** Returns the HTTP method name when `call` is `app.{get,post,put,patch,delete}(...)`. @example getAppRouteMethod(node) // 'get' */
function getAppRouteMethod(call: TSESTree.CallExpression): string | undefined {
  if (
    call.callee.type === 'MemberExpression'
    && !call.callee.computed
    && call.callee.object.type === 'Identifier'
    && call.callee.object.name === 'app'
    && call.callee.property.type === 'Identifier'
    && ROUTE_METHODS.has(call.callee.property.name)
  ) {
    return call.callee.property.name;
  }
  return undefined;
}

/** Finds a named non-computed property on an object literal. @example findObjectProperty(opts, 'schema') */
function findObjectProperty(obj: TSESTree.ObjectExpression, name: string) {
  for (const prop of obj.properties) {
    if (prop.type === 'Property' && !prop.computed && prop.key.type === 'Identifier' && prop.key.name === name) {
      return prop;
    }
  }
  return undefined;
}

/** Resolves an inline array or a local `const` array identifier. @example resolveHookArray(expr, hookArrays) */
function resolveHookArray(
  node: TSESTree.Node,
  hookArrays: ReadonlyMap<string, TSESTree.ArrayExpression>,
): TSESTree.ArrayExpression | undefined {
  if (node.type === 'ArrayExpression') return node;
  if (node.type === 'Identifier') return hookArrays.get(node.name);
  return undefined;
}

/**
 * Checks that `preValidation` ends with `app.limits.<tier>` and places `authenticate` before any permission hook.
 * @example isValidPreValidationOrder(arrayNode) // true for [authenticate, requirePermission('read:tasks'), app.limits.general]
 */
function isValidPreValidationOrder(array: TSESTree.ArrayExpression): boolean {
  const elements = array.elements;
  if (elements.length === 0) return false;

  const last = elements.at(-1);
  if (!last || !isAppLimitMember(last)) return false;

  let authIndex = -1;
  let permissionIndex = -1;
  elements.forEach((element, index) => {
    if (!element) return;
    if (element.type === 'Identifier' && element.name === 'authenticate') authIndex = index;
    if (
      element.type === 'CallExpression'
      && element.callee.type === 'Identifier'
      && PERMISSION_HELPERS.has(element.callee.name)
    ) {
      permissionIndex = index;
    }
  });

  return permissionIndex === -1 || (authIndex !== -1 && authIndex < permissionIndex);
}

/** Returns true when `node` is `app.limits.<tier>`. @example isAppLimitMember(node) */
function isAppLimitMember(node: TSESTree.Node): boolean {
  return (
    node.type === 'MemberExpression'
    && !node.computed
    && node.property.type === 'Identifier'
    && node.object.type === 'MemberExpression'
    && !node.object.computed
    && node.object.object.type === 'Identifier'
    && node.object.object.name === 'app'
    && node.object.property.type === 'Identifier'
    && node.object.property.name === 'limits'
  );
}
