// ESLint rules enforcing the frontend Modal lifecycle and form-modal hook/view contracts.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { repositoryPath } from './boundaries.ts';

const FORM_MODAL_HOOK_FILE = /\/hooks\/use[A-Z]\w*Modal\.tsx?$/;
const FORM_MODAL_VIEW_FILE = /\/([A-Z]\w*Modal)\.tsx$/;
const MODAL_COMPONENT_IMPORT = /\/(?:[A-Z]\w*)?Modal(?:\.tsx)?$/;
const CALLER_MODAL_PROPS = new Set(['id', 'isOpen', 'onClose', 'save', 'formId', 'footer', 'action', 'statusMessages']);
const BANNED_FORM_MODAL_HOOK_KEY = /^(?:setValue|getValues|onValid|isFormLocked|isOpen|save|statusMessages|error|(?:toggle|update|change|on)[A-Z]\w*)$/;

/** Reports keys a form modal hook (a modal hook that calls useForm) returns outside the scaffolded shape. */
export const formModalHook: TSESLint.RuleModule<'noUseMutation' | 'bannedKey', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep form modal hook return keys in the scaffolded shape.' },
    schema: [],
    messages: {
      noUseMutation: 'Modal handles submission. Expose validated form input from this hook.',
      bannedKey: 'Form modal hooks do not return {{key}}; expose field selectors and a validated submit handler.',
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

/** Enforces on-demand opening at call sites and the shared Modal's lifecycle boundary. */
export const modalOpening: TSESLint.RuleModule<'useOpenModal' | 'sharedModalProps', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Open dialog instances through useOpenModal and give the shared Modal its content and submit action.' },
    schema: [],
    messages: {
      useOpenModal: 'Open the modal with useOpenModal() and supply the opening data in the action.',
      sharedModalProps: 'The shared Modal owns opening, closing, and submission state.',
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

          if (!/\/Modal(?:\.tsx)?$/.test(source)) continue;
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

/** Reports a form modal view (a <Name>Modal.tsx that renders a form) that does not bind its hook as const form = use<Name>(props). */
export const formModalView: TSESLint.RuleModule<'bindForm' | 'noDestructure', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Bind a form modal view to its hook as const form = use<Name>(props).' },
    schema: [],
    messages: {
      bindForm: 'Bind the hook as const form = {{hookName}}(props) or pass props.data to a modal body hook.',
      noDestructure: 'Read form state as form.x instead of destructuring form.',
    },
  },
  defaultOptions: [],
  create(context) {
    const viewName = FORM_MODAL_VIEW_FILE.exec(repositoryPath(context.filename))?.[1];
    if (!viewName) return {};

    const hookName = `use${viewName}`;
    let rendersForm = false;
    const problems: Array<TSESLint.ReportDescriptor<'bindForm' | 'noDestructure'>> = [];
    return {
      'JSXOpeningElement[name.name="form"]'() {
        rendersForm = true;
      },
      [`CallExpression[callee.name="${hookName}"]`](node: TSESTree.CallExpression) {
        const binding = node.parent;
        const bindsForm = binding?.type === 'VariableDeclarator'
          && binding.id.type === 'Identifier'
          && binding.id.name === 'form';
        const [argument, ...extraArguments] = node.arguments;
        const passesProps = !extraArguments.length && (
          (argument?.type === 'Identifier' && argument.name === 'props')
          || (
            argument?.type === 'MemberExpression'
            && !argument.computed
            && argument.object.type === 'Identifier'
            && argument.object.name === 'props'
            && argument.property.type === 'Identifier'
            && argument.property.name === 'data'
          )
        );
        if (!bindsForm || !passesProps) {
          problems.push({ node, messageId: 'bindForm', data: { hookName } });
        }
      },
      'VariableDeclarator[id.type="ObjectPattern"][init.name="form"]'(declarator: TSESTree.VariableDeclarator) {
        problems.push({ node: declarator, messageId: 'noDestructure' });
      },
      'Program:exit'() {
        if (rendersForm) problems.forEach(problem => context.report(problem));
      },
    };
  },
};

/** Keeps a mode-only add/edit union inside the opening owner. */
export const formModalRecord: TSESLint.RuleModule<'privateTarget', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Pass the saved record directly to simple add/edit forms.' },
    schema: [],
    messages: {
      privateTarget: 'Keep this add/edit target private to the opening owner. Pass the optional saved record to the modal form.',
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
