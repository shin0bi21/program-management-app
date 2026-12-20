#!/usr/bin/env node
// Print backend feature paths or a test, mutation, or reference-value outline.
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { renderFeatureLayout } from './layout.ts';
import { mutationPresets } from './mutation/presets.ts';
import { renderReference } from './reference/preset.ts';
import { testPresets } from './test/presets.ts';

/** Prints the requested outline or CLI help. @example main() */
function main(): void {
  const args = process.argv.slice(2);
  const help = args.at(-1);
  if (help === '--help' || help === '-h') {
    const group = args.length === 2 ? args[0] : undefined;
    if (args.length === 1 || group === 'feature' || group === 'test' || group === 'mutation' || group === 'reference') {
      console.log(usage(group));
      return;
    }
  }

  const outline = scaffoldBackend(args);
  if (outline === undefined) {
    console.error(usage());
    process.exitCode = 2;
    return;
  }
  process.stdout.write(outline);
}

/** Lists commands and examples for a backend scaffold group. @example usage('test') */
function usage(group?: string): string {
  const feature = `Preview paths for a backend feature:
  npm run --silent scaffold:backend -- feature <feature-path> [capability...]
  Use a path relative to backend/src/features. The preview includes common and the requested capabilities.
  Example: npm run --silent scaffold:backend -- feature staff/schedules calendar table`;
  const tests = `Test an existing backend owner:
  npm run --silent scaffold:backend -- test <${[...testPresets.keys()].join('|')}>
  Example: npm run --silent scaffold:backend -- test policy
  Save the outline beside its owner as <name>.<layer>.test.ts. The query preset tests a read service.`;
  const mutations = `Implement an audited mutation:
  npm run --silent scaffold:backend -- mutation <${[...mutationPresets.keys()].join('|')}> <table>
  Example: npm run --silent scaffold:backend -- mutation save schools`;
  const references = `Add a labeled reference value:
  npm run --silent scaffold:backend -- reference <domain> <field>
  Example: npm run --silent scaffold:backend -- reference task priority`;

  if (group === 'feature') return feature;
  if (group === 'test') return tests;
  if (group === 'mutation') return mutations;
  if (group === 'reference') return references;
  return `Backend scaffolds print file paths and TypeScript outlines.

${feature}

${tests}

${mutations}

${references}

Feature layout and development flow: docs/backend/README.md`;
}

/** Returns the selected outline, or undefined for invalid input. @example scaffoldBackend(['test', 'service']) */
export function scaffoldBackend(args: string[]): string | undefined {
  const [group, preset, table] = args;
  if (group === 'feature' && args.length >= 2) return renderFeatureLayout(preset, args.slice(2));
  if (group === 'test' && args.length === 2) return testPresets.get(preset);
  if (group === 'mutation' && args.length === 3 && /^[a-z][a-z0-9_]*$/.test(table)) {
    return mutationPresets.get(preset)?.(table);
  }
  if (group === 'reference' && args.length === 3) {
    const [, domain, field] = args;
    const camelCase = /^[a-z][a-zA-Z0-9]*$/;
    if (camelCase.test(domain) && camelCase.test(field)) return renderReference(domain, field);
  }
  return undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
