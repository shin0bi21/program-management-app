// Plans a shared frontend feature under frontend/src/common/features/<FeatureName>/.
import { join } from 'node:path';
import { FRONTEND_FEATURES_ROOT } from '../../architecture/frontend.ts';
import { createEmptyPlan, type ScaffoldPlan } from '../shared/workspace.ts';
import { componentPlan } from './components/component.ts';
import type { ScaffoldContext } from './context.ts';

const FEATURE_LAYERS = new Set(['components', 'hooks']);
const REFERENCE_HOOK = 'frontend/src/common/features/referenceData/hooks/useReferenceData.ts';

/**
 * Plans `hooks/use<Name>.ts` (the default) and, with `--with components`, `components/<Name>/<Name>.tsx`.
 * @example featurePlan(context, 'BudgetAlerts', ['components', 'hooks'])
 */
export function featurePlan(context: ScaffoldContext, name: string, layers: string[] = []): ScaffoldPlan {
  context.assertName(name, 'Feature name');
  const selected = layers.length > 0 ? layers : ['hooks'];
  const unknown = selected.find(layer => !FEATURE_LAYERS.has(layer));
  if (unknown) throw new Error(`Unsupported feature layer "${unknown}". Allowed --with layers: components, hooks.`);

  const directory = join(context.workspace.repoRoot, FRONTEND_FEATURES_ROOT, name);
  const plan = selected.includes('components')
    ? componentPlan(context, join(directory, 'components'), name)
    : createEmptyPlan();

  if (selected.includes('hooks')) {
    const hookPath = join(directory, 'hooks', `use${name}.ts`);
    plan.set(hookPath, context.stub(hookPath, {
      name: `use${name}`,
      summary: `Supplies shared ${name} state to the pages that use it.`,
      reference: REFERENCE_HOOK,
    }));
  }
  return plan;
}
