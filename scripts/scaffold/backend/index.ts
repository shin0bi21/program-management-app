#!/usr/bin/env node
// Plan and generate new backend features/capabilities with ts-morph, or print mutation/reference outlines.
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { BACKEND_FEATURE_ROOT, featureStructureViolation, isCamelCase } from '../../architecture/backend.ts';
import { CliUsageError, createWorkspace, publishPlan } from '../shared/workspace.ts';
import { planBackendCapability } from './capabilities.ts';
import { planBackendFeature } from './feature.ts';
import { mutationPresets } from './mutation.ts';
import { renderReference } from './reference.ts';

/** Prints help, generates new backend feature/capability files, or prints a mutation/reference outline. @example main() */
function main(): void {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    const group = argv.length === 2 ? argv.find(arg => !arg.startsWith('-')) : undefined;
    console.log(usage(group));
    return;
  }

  const output = scaffoldBackend(argv);
  console.log(Array.isArray(output) ? output.join('\n') : output.trimEnd());
}

/**
 * Supplies backend scaffold commands and examples without writing files.
 * @example usage('feature').includes('--dry-run') // true
 */
function usage(group?: string): string {
  const feature = `Create a backend feature (contract, policy, and routes, with service stubs to build like Tasks):
  npm run --silent scaffold:backend -- feature <feature-path> <domain> [capability...] [--dry-run]
  Example: npm run --silent scaffold:backend -- feature admin/budgets budget table calendar --dry-run`;
  const capability = `Create a capability folder (contract and routes, with a service stub) under a backend feature:
  npm run --silent scaffold:backend -- capability <feature-path> <domain> <capability> [--dry-run]
  Example: npm run --silent scaffold:backend -- capability admin/budgets budget dashboard --dry-run`;
  const mutations = `Print an audited data-service mutation outline:
  npm run --silent scaffold:backend -- mutation <${[...mutationPresets.keys()].join('|')}> <table>
  Example: npm run --silent scaffold:backend -- mutation save budgets`;
  const references = `Print a labeled reference-value outline:
  npm run --silent scaffold:backend -- reference <domain> <field>
  Example: npm run --silent scaffold:backend -- reference budget status`;

  if (group === 'feature') return feature;
  if (group === 'capability') return capability;
  if (group === 'mutation') return mutations;
  if (group === 'reference') return references;
  return `Usage:
${feature}

${capability}

${mutations}

${references}

  npm run --silent scaffold:backend -- -h | --help`;
}

/**
 * Executes a backend scaffold request: creates new feature files (returning relative paths) or returns a snippet.
 * @example scaffoldBackend(['feature', 'admin/budgets', 'budget', 'table', '--dry-run'])
 */
export function scaffoldBackend(argv: string[]): string[] | string {
  const dryRun = argv.includes('--dry-run');
  const positional = argv.filter(arg => arg !== '--dry-run');
  const unknownFlag = positional.find(arg => arg.startsWith('-'));
  if (unknownFlag) throw new CliUsageError(`Unknown option: ${unknownFlag}\n\n${usage()}`);

  const [group, ...args] = positional;
  if (group === 'feature' && args.length >= 2) {
    const [featurePath, domain, ...capabilities] = args;
    const workspace = createWorkspace();
    const plan = planBackendFeature(workspace, featurePath!, domain!, capabilities);
    return publishPlan(workspace, join(workspace.repoRoot, BACKEND_FEATURE_ROOT), plan, dryRun, featureStructureViolation);
  }

  if (group === 'capability' && args.length === 3) {
    const [featurePath, domain, capability] = args;
    const workspace = createWorkspace();
    const plan = planBackendCapability(workspace, featurePath!, domain!, capability!);
    return publishPlan(workspace, join(workspace.repoRoot, BACKEND_FEATURE_ROOT), plan, dryRun, featureStructureViolation);
  }

  if (!dryRun && group === 'mutation' && args.length === 2 && /^[a-z][a-z0-9_]*$/.test(args[1]!)) {
    const render = mutationPresets.get(args[0]!);
    if (render) return render(args[1]!);
  }

  if (!dryRun && group === 'reference' && args.length === 2) {
    const [domain, field] = args;
    if (isCamelCase(domain!) && isCamelCase(field!)) return renderReference(domain!, field!);
  }

  throw new CliUsageError(usage());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = error instanceof CliUsageError ? 2 : 1;
  }
}
