#!/usr/bin/env node

// Plan and optionally create frontend scaffold files; see usage() for commands.
// Flow: validate the request, check destinations, then preview or write files.

import { lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { createContext, toPosix, type ScaffoldContext, type ScaffoldPlan } from './context.ts';
import { calendarPlan } from './components/calendar.ts';
import { dashboardPlan } from './components/dashboard.ts';
import { modalPlan } from './components/modal.ts';
import { pagePlan } from './page/preset.ts';
import { tablePlan } from './components/table.ts';

export type { ScaffoldContext, ScaffoldPlan } from './context.ts';

class CliUsageError extends Error {}

interface ScaffoldRequest {
  dryRun: boolean;
  plan: ScaffoldPlan;
}

/**
 * Prints help or generates the requested scaffold and reports its paths.
 * @example main() // with --help, prints usage without creating files.
 */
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
 * Supplies frontend preset commands and preview examples without creating files.
 * @example usage().includes('--dry-run') // true
 */
function usage(): string {
  return `Usage:
  npm run scaffold:frontend -- page <PagePath> [Domain] [--dry-run]
  npm run scaffold:frontend -- modal <owner-path> <NameModal> [--dry-run]
  npm run scaffold:frontend -- table <owner-path> <NameTable> [--dry-run]
  npm run scaffold:frontend -- calendar <owner-path> <NameCalendar> [--dry-run]
  npm run scaffold:frontend -- dashboard <owner-path> <NameDashboard> [--dry-run]
  npm run scaffold:frontend -- -h | --help

Every preset generates implementation files and colocated test outlines together.

Examples:
  npm run scaffold:frontend -- page Hours --dry-run
  npm run scaffold:frontend -- page Staff/Schedules Schedule --dry-run
  npm run scaffold:frontend -- modal frontend/src/pages/Staff/Schedules/components ScheduleModal
  npm run scaffold:frontend -- table frontend/src/pages/Staff/Schedules/components ScheduleTable
  npm run scaffold:frontend -- calendar frontend/src/pages/Staff/Schedules/components ScheduleCalendar
  npm run scaffold:frontend -- dashboard frontend/src/pages/Programming/Programs/components ProgramEnrollmentDashboard --dry-run
  npm run scaffold:frontend -- dashboard frontend/src/pages/Programming/Sessions/components/SessionDashboard SessionParticipationDashboard --dry-run`;
}

/**
 * Plans frontend implementation and test files, rejecting overwrites; dry-run returns paths without writing.
 * @example scaffoldFrontend(['page', 'Hours', '--dry-run']) // planned repository-relative paths
 */
export function scaffoldFrontend(argv: string[]): string[] {
  // 1. Validate the request and every planned destination before creating files.
  const context = createContext();
  const { dryRun, plan } = parseRequest(context, argv);
  plan.files.forEach((_contents, path) => {
    context.assertInside(path, context.frontendRoot, 'Scaffold destination');
  });

  // 2. Reject existing destinations so scaffolding never overwrites an owner.
  const conflicts = [...plan.files.keys()].filter(pathExists);
  if (conflicts.length) {
    throw new Error(`Refusing to overwrite existing files:\n${conflicts.map(toPosix).join('\n')}`);
  }

  // 3. Return repository-relative destinations immediately for a dry run.
  const plannedFiles = [...plan.files.keys()].map(path => toPosix(relative(context.repoRoot, path)));
  if (dryRun) return plannedFiles;

  // 4. Create missing directories and publish each file exclusively.
  plan.files.forEach((contents, path) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, { flag: 'wx' });
  });
  return plannedFiles;
}

/**
 * Builds a validated preset plan from CLI tokens, rejecting unknown presets or incorrect argument counts.
 * @example parseRequest(context, ['page', 'Hours', '--dry-run']).dryRun // true
 */
function parseRequest(context: ScaffoldContext, argv: string[]): ScaffoldRequest {
  // 1. Separate preview mode from the preset and positional arguments, rejecting unknown flags.
  const dryRun = argv.includes('--dry-run');
  const positional = argv.filter(argument => argument !== '--dry-run');
  const unknownFlag = positional.find(argument => argument.startsWith('-'));
  if (unknownFlag) throw new CliUsageError(`Unknown option: ${unknownFlag}\n\n${usage()}`);
  const [kind, ...args] = positional;

  // 2. Require the exact argument count for the selected preset.
  if (kind === 'page' && (args.length === 1 || args.length === 2)) return { dryRun, plan: pagePlan(context, args[0], args[1]) };
  if (kind === 'modal' && args.length === 2) return { dryRun, plan: modalPlan(context, args[0], args[1]) };
  if (kind === 'table' && args.length === 2) return { dryRun, plan: tablePlan(context, args[0], args[1]) };
  if (kind === 'calendar' && args.length === 2) return { dryRun, plan: calendarPlan(context, args[0], args[1]) };
  if (kind === 'dashboard' && args.length === 2) return { dryRun, plan: dashboardPlan(context, args[0], args[1]) };
  throw new CliUsageError(usage());
}

/**
 * Checks whether a destination exists, including symlinks; errors other than missing paths propagate.
 * @example pathExists('/missing/file.ts') // false
 */
function pathExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (cause) {
    if (cause instanceof Error && 'code' in cause && cause.code === 'ENOENT') return false;
    throw cause;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = error instanceof CliUsageError ? 2 : 1;
  }
}
