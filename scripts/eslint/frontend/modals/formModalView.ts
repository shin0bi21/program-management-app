// ESLint rule enforcing that form modal views bind their hook as const form = use<Name>(props).
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import {
  FORM_MODAL_BINDING,
  FORM_MODAL_DATA_PROP,
  FORM_MODAL_PROPS_PARAM,
  FORM_MODAL_VIEW_FILE,
  MODAL_SCAFFOLD_COMMAND,
} from '../../../architecture/frontend.ts';
import { repositoryPath } from '../../helpers.ts';

/** Reports a form modal view (a <Name>Modal.tsx that renders a form) that does not bind its hook as const form = use<Name>(props). */
export const formModalView: TSESLint.RuleModule<'bindForm' | 'noDestructure', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Bind a form modal view to its hook as const form = use<Name>(props).' },
    schema: [],
    messages: {
      bindForm: `Bind the hook as const ${FORM_MODAL_BINDING} = {{hookName}}(${FORM_MODAL_PROPS_PARAM}) or pass ${FORM_MODAL_PROPS_PARAM}.${FORM_MODAL_DATA_PROP} to a modal body hook (${MODAL_SCAFFOLD_COMMAND}).`,
      noDestructure: `Read form state as ${FORM_MODAL_BINDING}.x instead of destructuring ${FORM_MODAL_BINDING} (${MODAL_SCAFFOLD_COMMAND}).`,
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
          && binding.id.name === FORM_MODAL_BINDING;
        const [argument, ...extraArguments] = node.arguments;
        const passesProps = !extraArguments.length && (
          (argument?.type === 'Identifier' && argument.name === FORM_MODAL_PROPS_PARAM)
          || (
            argument?.type === 'MemberExpression'
            && !argument.computed
            && argument.object.type === 'Identifier'
            && argument.object.name === FORM_MODAL_PROPS_PARAM
            && argument.property.type === 'Identifier'
            && argument.property.name === FORM_MODAL_DATA_PROP
          )
        );
        if (!bindsForm || !passesProps) {
          problems.push({ node, messageId: 'bindForm', data: { hookName } });
        }
      },
      [`VariableDeclarator[id.type="ObjectPattern"][init.name="${FORM_MODAL_BINDING}"]`](declarator: TSESTree.VariableDeclarator) {
        problems.push({ node: declarator, messageId: 'noDestructure' });
      },
      'Program:exit'() {
        if (rendersForm) problems.forEach(problem => context.report(problem));
      },
    };
  },
};
