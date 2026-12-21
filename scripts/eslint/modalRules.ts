// ESLint rules enforcing the frontend Modal lifecycle and form-modal hook/view contracts.
import type { Rule } from 'eslint';
import { repositoryPath } from './boundaries.ts';

const FORM_MODAL_HOOK_FILE = /\/hooks\/use[A-Z]\w*Modal\.tsx?$/;
const FORM_MODAL_VIEW_FILE = /\/([A-Z]\w*Modal)\.tsx$/;
const MODAL_COMPONENT_IMPORT = /\/(?:[A-Z]\w*)?Modal(?:\.tsx)?$/;
const CALLER_MODAL_PROPS = new Set(['id', 'isOpen', 'onClose', 'save', 'formId', 'footer', 'action', 'statusMessages']);
const BANNED_FORM_MODAL_HOOK_KEY = /^(?:setValue|getValues|onValid|isFormLocked|isOpen|save|statusMessages|error|(?:toggle|update|change|on)[A-Z]\w*)$/;

interface NamedNode {
  type: string;
  name?: string;
  id?: { type: string; name?: string } | null;
}

interface JsxOpeningShape {
  name: NamedNode;
  attributes: Array<{ type: string; name?: NamedNode }>;
}

interface CallShape {
  parent: { type: string; id?: NamedNode };
  arguments: Array<{ type: string; name?: string; object?: { name?: string }; property?: { name?: string } }>;
}

interface TsTargetMember {
  type: string;
  key?: NamedNode;
  typeAnnotation?: {
    typeAnnotation?: {
      type: string;
      literal?: { value?: unknown };
    };
  };
}

interface TsTargetBranch {
  type: string;
  members?: TsTargetMember[];
}

/** Reports keys a form modal hook (a modal hook that calls useForm) returns outside the scaffolded shape. */
export const formModalHook: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep form modal hook return keys in the scaffolded shape.' },
    schema: [],
  },
  create(context) {
    if (!FORM_MODAL_HOOK_FILE.test(repositoryPath(context.filename))) return {};

    let callsUseForm = false;
    const returnedKeys: Array<Rule.Node & { name: string }> = [];
    return {
      'ImportDeclaration[source.value="@tanstack/react-query"] > ImportSpecifier[imported.name="useMutation"]'(node: Rule.Node) {
        context.report({ node, message: 'Modal handles submission. Expose validated form input from this hook.' });
      },
      'CallExpression[callee.name="useForm"]'() {
        callsUseForm = true;
      },
      'ExportDefaultDeclaration > FunctionDeclaration > BlockStatement > ReturnStatement > ObjectExpression > Property[key.type="Identifier"]'(node: Rule.Node) {
        const property = node as unknown as { key: Rule.Node & { name: string } };
        returnedKeys.push(property.key);
      },
      'Program:exit'() {
        if (!callsUseForm) return;
        for (const key of returnedKeys) {
          if (BANNED_FORM_MODAL_HOOK_KEY.test(key.name)) {
            context.report({
              node: key,
              message: `Form modal hooks do not return ${key.name}; expose field selectors and a validated submit handler.`,
            });
          }
        }
      },
    };
  },
};

/** Enforces on-demand opening at call sites and the shared Modal's lifecycle boundary. */
export const modalOpening: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Open dialog instances through useOpenModal and give the shared Modal its content and submit action.' },
    schema: [],
  },
  create(context) {
    const imports = new Map<string, string>();
    const openingElements: Rule.Node[] = [];
    const filename = repositoryPath(context.filename);

    return {
      ImportDeclaration(node) {
        const source = String(node.source.value);
        const defaultImport = node.specifiers.find(specifier => specifier.type === 'ImportDefaultSpecifier');
        const isTypeOnly = 'importKind' in node && node.importKind === 'type';
        if (!isTypeOnly && defaultImport && MODAL_COMPONENT_IMPORT.test(source)) {
          imports.set(defaultImport.local.name, source);
        }
      },
      JSXOpeningElement(node: Rule.Node) {
        const element = node as unknown as JsxOpeningShape;
        if (element.name.type === 'JSXIdentifier') openingElements.push(node);
      },
      'Program:exit'() {
        for (const node of openingElements) {
          const element = node as unknown as JsxOpeningShape;
          const source = imports.get(element.name.name ?? '');
          if (!source) continue;
          if (filename === 'frontend/src/auth/reauth/ReAuthProvider.tsx' && /\/ReLoginModal(?:\.tsx)?$/.test(source)) continue;

          const isDefinition = context.sourceCode.getAncestors(node).some(ancestor =>
            ancestor.type === 'FunctionDeclaration' && /Modal$/.test((ancestor as unknown as NamedNode).id?.name ?? ''),
          );
          if (!isDefinition) {
            context.report({
              node: element.name as unknown as Rule.Node,
              message: 'Open the modal with useOpenModal() and supply the opening data in the action.',
            });
          }

          if (!/\/Modal(?:\.tsx)?$/.test(source)) continue;
          for (const attribute of element.attributes) {
            if (attribute.type === 'JSXAttribute' && attribute.name?.name && CALLER_MODAL_PROPS.has(attribute.name.name)) {
              context.report({
                node: attribute.name as unknown as Rule.Node,
                message: 'The shared Modal owns opening, closing, and submission state.',
              });
            }
          }
        }
      },
    };
  },
};

/** Reports a form modal view (a <Name>Modal.tsx that renders a form) that does not bind its hook as const form = use<Name>(props). */
export const formModalView: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Bind a form modal view to its hook as const form = use<Name>(props).' },
    schema: [],
  },
  create(context) {
    const viewName = FORM_MODAL_VIEW_FILE.exec(repositoryPath(context.filename))?.[1];
    if (!viewName) return {};

    const hookName = `use${viewName}`;
    let rendersForm = false;
    const problems: Array<{ node: Rule.Node; message: string }> = [];
    return {
      'JSXOpeningElement[name.name="form"]'() {
        rendersForm = true;
      },
      [`CallExpression[callee.name="${hookName}"]`](node: Rule.Node) {
        const call = node as unknown as CallShape;
        const binding = call.parent;
        const bindsForm = binding.type === 'VariableDeclarator' && binding.id?.type === 'Identifier' && binding.id.name === 'form';
        const [argument, ...extraArguments] = call.arguments;
        const passesProps = !extraArguments.length && (
          (argument?.type === 'Identifier' && argument.name === 'props')
          || (argument?.type === 'MemberExpression' && argument.object?.name === 'props' && argument.property?.name === 'data')
        );
        if (!bindsForm || !passesProps) {
          problems.push({ node, message: `Bind the hook as const form = ${hookName}(props) or pass props.data to a modal body hook.` });
        }
      },
      'VariableDeclarator[id.type="ObjectPattern"][init.name="form"]'(declarator: Rule.Node) {
        problems.push({ node: declarator, message: 'Read form state as form.x instead of destructuring form.' });
      },
      'Program:exit'() {
        if (rendersForm) problems.forEach(problem => context.report(problem));
      },
    };
  },
};

/** Keeps a mode-only add/edit union inside the opening owner. */
export const formModalRecord: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Pass the saved record directly to simple add/edit forms.' },
    schema: [],
  },
  create(context) {
    const filename = repositoryPath(context.filename);
    const selectors = [
      'ExportNamedDeclaration > TSTypeAliasDeclaration[id.name=/(?:Modal|Form)Target$/] > TSUnionType[types.length=2]',
    ];
    if (FORM_MODAL_HOOK_FILE.test(filename) || FORM_MODAL_VIEW_FILE.test(filename)) {
      selectors.push('TSPropertySignature[key.name="target"] > TSTypeAnnotation > TSUnionType[types.length=2]');
    }

    return {
      [selectors.join(', ')](node: Rule.Node) {
        const union = node as unknown as { types: TsTargetBranch[] };
        const add = union.types.find(type => modalTargetMode(type) === 'add');
        const edit = union.types.find(type => modalTargetMode(type) === 'edit');
        if (add?.members?.length === 1 && edit?.members?.length === 2) {
          context.report({
            node,
            message: 'Keep this add/edit target private to the opening owner. Pass the optional saved record to the modal form.',
          });
        }
      },
    };
  },
};

/**
 * Reads the discriminant of an inline modal target branch.
 * @example modalTargetMode(branch) // 'edit' for { mode: 'edit'; program: Program }
 */
function modalTargetMode(branch: TsTargetBranch): unknown {
  if (branch.type !== 'TSTypeLiteral') return undefined;
  const mode = branch.members?.find(member => member.type === 'TSPropertySignature' && member.key?.name === 'mode');
  const annotation = mode?.typeAnnotation?.typeAnnotation;
  return annotation?.type === 'TSLiteralType' ? annotation.literal?.value : undefined;
}
