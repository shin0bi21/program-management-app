// Plans a component folder stub with an optional local hook and stylesheet.
import { join } from 'node:path';
import { createEmptyPlan, toKebabCase, toPosix, type ScaffoldPlan } from '../../shared/workspace.ts';
import type { ScaffoldContext } from '../context.ts';

const COMPONENT_EXTRAS = new Set(['hooks', 'css']);
const REFERENCE_COMPONENT = 'frontend/src/common/components/FilterCard/FilterCard.tsx';
const REFERENCE_HOOK = 'frontend/src/pages/Staff/Tasks/components/TaskTable/hooks/useTaskTable.tsx';

/**
 * Plans `<owner>/<Name>/<Name>.tsx` and, with `--with`, `hooks/use<Name>.ts` and `<Name>.css`.
 * @example componentPlan(context, 'frontend/src/common/components', 'StatusBadge', ['hooks', 'css'])
 */
export function componentPlan(
  context: ScaffoldContext,
  ownerPath: string,
  name: string,
  extras: string[] = [],
): ScaffoldPlan {
  const unknown = extras.find(item => !COMPONENT_EXTRAS.has(item));
  if (unknown) throw new Error(`Unsupported component option "${unknown}". Allowed --with layers: hooks, css.`);
  context.assertName(name, 'Component name');

  const owner = context.owner(ownerPath, 'Component owner');
  if (!toPosix(owner).endsWith('/components')) {
    throw new Error('Component owner must be common/components, a feature components directory, or a page components directory.');
  }

  const directory = join(owner, name);
  const componentPath = join(directory, `${name}.tsx`);
  const plan = createEmptyPlan();
  plan.set(componentPath, context.stub(componentPath, {
    name,
    summary: `Renders ${name}.`,
    reference: REFERENCE_COMPONENT,
  }));

  if (extras.includes('hooks')) {
    const hookPath = join(directory, 'hooks', `use${name}.ts`);
    plan.set(hookPath, context.stub(hookPath, {
      name: `use${name}`,
      summary: `Supplies ${name}'s local state.`,
      reference: REFERENCE_HOOK,
    }));
  }
  if (extras.includes('css')) {
    plan.set(join(directory, `${name}.css`), `.${toKebabCase(name)} {\n  display: block;\n}\n`);
  }
  return plan;
}
