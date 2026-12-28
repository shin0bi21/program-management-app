#!/usr/bin/env node
// Creates stub frontend pages, page hooks, widgets, components, and features that point at live reference files.
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { frontendStructureViolation } from '../../architecture/frontend.ts';
import { CliUsageError, publishPlan, type ScaffoldPlan } from '../shared/workspace.ts';
import { componentPlan } from './components/component.ts';
import { isWidgetKind, widgetPlan } from './components/widget.ts';
import { createContext, type ScaffoldContext } from './context.ts';
import { featurePlan } from './feature.ts';
import { pageHooksPlan, pagePlan } from './page.ts';

interface ParsedOptions {
  dryRun: boolean;
  backend?: string;
  withLayers: string[];
  positional: string[];
}

/** Prints help or generates the requested frontend scaffold and reports created paths. @example main() */
function main(): void {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(usage());
    return;
  }

  const files = scaffoldFrontend(argv);
  console.log(files.join('\n'));
}

/**
 * Supplies frontend preset commands and preview examples.
 * @example usage().includes('--dry-run') // true
 */
function usage(): string {
  return `Usage:
  npm run scaffold:frontend -- page <PagePath> [Domain] [--with preferences,actions,selection,referenceData] [--backend <feature-path>] [--dry-run]
  npm run scaffold:frontend -- hook <PagePath> <preferences|actions|selection|referenceData> [Domain] [--backend <feature-path>] [--dry-run]
  npm run scaffold:frontend -- table <owner-path> <NameTable> [--backend <feature-path>] [--dry-run]
  npm run scaffold:frontend -- calendar <owner-path> <NameCalendar> [--backend <feature-path>] [--dry-run]
  npm run scaffold:frontend -- modal <owner-path> <NameModal> [--backend <feature-path>] [--dry-run]
  npm run scaffold:frontend -- dashboard <owner-path> <NameDashboard> [--dry-run]
  npm run scaffold:frontend -- component <owner-path> <ComponentName> [--with hooks,css] [--dry-run]
  npm run scaffold:frontend -- feature <FeatureName> [--with components,hooks] [--dry-run]
  npm run scaffold:frontend -- -h | --help

Every preset creates new stub files in their canonical folders without editing existing files. Each stub's JSDoc
names the live file to build it like and, for contract-linked presets, the backend contract it is typed from; the
contract must already exist. Write the tests with the implementation.

Examples:
  npm run scaffold:frontend -- page Admin/Budgets Budget --with preferences,actions,selection --dry-run
  npm run scaffold:frontend -- hook Admin/Budgets referenceData Budget --dry-run
  npm run scaffold:frontend -- table frontend/src/pages/Admin/Budgets/components BudgetTable --dry-run
  npm run scaffold:frontend -- calendar frontend/src/pages/Admin/Budgets/components BudgetCalendar --dry-run
  npm run scaffold:frontend -- modal frontend/src/pages/Admin/Budgets/components BudgetModal --dry-run
  npm run scaffold:frontend -- dashboard frontend/src/pages/Admin/Budgets/components BudgetOverviewDashboard --dry-run
  npm run scaffold:frontend -- component frontend/src/common/components StatusBadge --with hooks,css --dry-run
  npm run scaffold:frontend -- feature BudgetAlerts --with components,hooks --dry-run`;
}

/**
 * Plans and creates frontend stub files; `--dry-run` previews paths only.
 * @example scaffoldFrontend(['page', 'Admin/Budgets', 'Budget', '--dry-run'])
 */
export function scaffoldFrontend(argv: string[]): string[] {
  const context = createContext();
  const { dryRun, plan } = buildPlan(context, parseOptions(argv));
  return publishPlan(context.workspace, context.frontendRoot, plan, dryRun, frontendStructureViolation);
}

/** Parses `--dry-run`, `--backend <path>`, and `--with <a,b>` flags from CLI arguments. @example parseOptions(['page', 'Hours', '--dry-run']) */
function parseOptions(argv: string[]): ParsedOptions {
  let dryRun = false;
  let backend: string | undefined;
  let withLayers: string[] = [];
  const positional: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    if (token === '--dry-run') {
      dryRun = true;
    } else if (token === '--backend') {
      const value = argv[index + 1];
      if (!value || value.startsWith('-')) throw new CliUsageError(`Missing value for --backend\n\n${usage()}`);
      backend = value;
      index += 1;
    } else if (token === '--with') {
      const value = argv[index + 1];
      if (!value || value.startsWith('-')) throw new CliUsageError(`Missing value for --with\n\n${usage()}`);
      withLayers = value.split(',').map(item => item.trim()).filter(Boolean);
      index += 1;
    } else if (token.startsWith('-')) {
      throw new CliUsageError(`Unknown option: ${token}\n\n${usage()}`);
    } else {
      positional.push(token);
    }
  }

  return { dryRun, backend, withLayers, positional };
}

/** Dispatches validated CLI tokens to the matching preset planner. */
function buildPlan(context: ScaffoldContext, options: ParsedOptions): { dryRun: boolean; plan: ScaffoldPlan } {
  const { dryRun, backend, withLayers, positional } = options;
  const [kind, ...args] = positional;

  if (kind !== 'page' && kind !== 'component' && kind !== 'feature' && withLayers.length > 0) {
    throw new CliUsageError(`--with is supported only for page, component, and feature presets.\n\n${usage()}`);
  }
  if ((kind === 'component' || kind === 'feature') && backend !== undefined) {
    throw new CliUsageError(`--backend is not used by the ${kind} preset.\n\n${usage()}`);
  }

  if (kind === 'page' && (args.length === 1 || args.length === 2)) {
    return { dryRun, plan: pagePlan(context, args[0]!, args[1], withLayers, backend) };
  }
  if (kind === 'hook' && (args.length === 2 || args.length === 3)) {
    const hookKinds = args[1]!.split(',').map(item => item.trim()).filter(Boolean);
    return { dryRun, plan: pageHooksPlan(context, args[0]!, hookKinds, args[2], backend) };
  }
  if (kind && isWidgetKind(kind) && args.length === 2) {
    return { dryRun, plan: widgetPlan(context, kind, args[0]!, args[1]!, backend) };
  }
  if (kind === 'component' && args.length === 2) {
    return { dryRun, plan: componentPlan(context, args[0]!, args[1]!, withLayers) };
  }
  if (kind === 'feature' && args.length === 1) {
    return { dryRun, plan: featurePlan(context, args[0]!, withLayers) };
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
