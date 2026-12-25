#!/usr/bin/env node

/**
 * Summarize completed GitHub development checks and production deployments in the CLI.
 *
 * Flow (see collectHistory() and renderReport()):
 *   1. Validate date, outcome, and component filters
 *   2. Identify the GitHub repository
 *   3. Collect completed attempts, job phases, test summaries, and optional commit ancestry
 *   4. Group comparable jobs and scopes, separating successful first attempts from failures
 *   5. Print the report
 *
 * Read-only.
 * See usage() for parameter details and examples.
 */

import { execFile } from 'node:child_process';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { promisify, stripVTControlCharacters } from 'node:util';

// Types, interfaces, and shared constants

type Branch = 'dev' | 'main';

type Component = 'frontend' | 'backend' | 'migrations' | 'infrastructure';

type TestMode = 'full' | 'related' | 'unknown';

interface TestSummary {
  component: 'backend' | 'frontend';
  mode: TestMode;
  suites: number | null;
  cases: number | null;
  logAvailable: boolean;
}

interface JobTiming {
  name: string;
  conclusion: string | null;
  durationSeconds: number | null;
  testSeconds: number | null;
  buildSeconds: number | null;
  checkSeconds: number | null;
  otherSeconds: number | null;
  tests?: TestSummary;
}

interface Run {
  runId: number;
  branch: Branch;
  group: string;
  attempt: number;
  conclusion: string;
  createdAt: string;
  durationSeconds: number;
  queueSeconds?: number | null;
  runnerSeconds?: number | null;
  flags?: Record<Component, boolean>;
  headSha?: string;
  pullRequest?: { number: number; title?: string };
  containsChange?: boolean | null;
  jobs?: JobTiming[];
}

interface ReportFilters {
  branch: Branch | null;
  start: string;
  end: string;
  outcome: 'success' | 'failures' | 'all';
  types: Component[];
  exclusive: boolean;
  change: string | null;
}

interface Options extends ReportFilters {
  help: boolean;
  json: boolean;
  repo: string | null;
}

interface HistorySnapshot {
  schemaVersion: 1;
  generatedAt: string;
  repository: string;
  filters: ReportFilters;
  runs: Run[];
}

interface Workflow {
  id: number;
  created_at: string;
  run_started_at: string;
  run_attempt: number;
  conclusion: string;
  head_branch: string;
  pull_requests: Array<{ number: number }>;
  head_sha?: string;
}

interface Step {
  name: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
}

interface Job extends Step {
  id: number;
  steps?: Step[];
}

interface PullRequest {
  number: number;
  created_at: string;
  closed_at: string | null;
  head: { ref: string };
  title?: string;
}

type Request = (endpoint: string, paginate?: boolean) => string | Promise<string>;

interface AttemptContext {
  base: string;
  branch: Branch;
  options: Options;
  request: Request;
  changeSha: string | null;
  pullRequest?: PullRequest;
  changeComparisons: Map<string, Promise<boolean>>;
}

const COMPONENTS: Component[] = ['frontend', 'backend', 'migrations', 'infrastructure'];

const TEST_STEP_NAMES = new Set(['Run tests', 'Run related tests', 'Test deployment planning']);

const CHECK_STEP_PREFIXES = [
  'Type check',
  'Run static checks',
  'Check migration history',
  'Apply migrations',
  'Validate migration checksums',
  'Verify generated database types are committed',
  'Validate production',
];

const execute = promisify(execFile);

/**
 * Validates CLI filters, resolves the repository, collects history, and prints the report.
 * Help returns before contacting GitHub; collection failures reach the entrypoint.
 * @example main() // with --help, prints the reference without running gh
 */
async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  let repository = options.repo ?? process.env.GITHUB_REPOSITORY?.trim();
  if (!repository) {
    const { stdout } = await execute('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);
    repository = stdout.trim();
  }

  const history = await collectHistory(repository, options);
  if (options.json) {
    const snapshot: HistorySnapshot = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      repository,
      filters: {
        branch: options.branch,
        start: options.start,
        end: options.end,
        outcome: options.outcome,
        types: options.types,
        exclusive: options.exclusive,
        change: options.change,
      },
      runs: filterRuns(history, options).sort(compareRuns),
    };
    console.log(JSON.stringify(snapshot, null, 2));
    return;
  }

  console.log(renderReport(history, options));
}

// CLI usage, argument parsing, and validation

/**
 * Parses CLI filters, expanding dates to inclusive UTC boundaries and defaulting the end to now.
 * Throws for missing or conflicting filters; --help returns before remaining validation.
 * @param argv - Arguments after the script path, with separate flag and value tokens.
 * @example parseArgs(['--start', '2026-09-01', '--dev']).start // '2026-09-01T00:00:00Z'
 */
function parseArgs(argv: string[]): Options {
  const options: Options = {
    branch: null, start: '', end: new Date().toISOString(), outcome: 'success',
    types: [], exclusive: false, help: false, change: null, json: false, repo: null,
  };

  let selectedOutcome: Options['outcome'] | null = null;
  let lastDays: number | null = null;
  let hasStart = false;
  let hasEnd = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '-h' || argument === '--help') return { ...options, help: true };

    if (argument === '--dev' || argument === '--main') {
      const branch = argument === '--dev' ? 'dev' : 'main';
      if (options.branch && options.branch !== branch) throw new Error('Choose either --dev or --main');

      options.branch = branch;
      continue;
    }

    if (['--success', '--failures', '--all'].includes(argument)) {
      const outcome = argument.slice(2) as Options['outcome'];
      if (selectedOutcome && selectedOutcome !== outcome) {
        throw new Error('Choose only one of --success, --failures, or --all');
      }

      options.outcome = outcome;
      selectedOutcome = outcome;
      continue;
    }

    if (argument === '--exclusive') {
      options.exclusive = true;
      continue;
    }

    if (argument === '--json') {
      options.json = true;
      continue;
    }

    if (!['--start', '--end', '--last-days', '--repo', '--type', '--change'].includes(argument)) {
      throw new Error(`Unknown option: ${argument}`);
    }

    index += 1;
    const value = argv[index];
    if (!value || value.startsWith('-')) throw new Error(`${argument} requires a value`);

    if (argument === '--start' || argument === '--end') {
      if (!validDate(value)) throw new Error(`${argument} must use a valid YYYY-MM-DD date`);

      if (argument === '--start') {
        options.start = `${value}T00:00:00Z`;
        hasStart = true;
      } else {
        options.end = `${value}T23:59:59.999Z`;
        hasEnd = true;
      }
    } else if (argument === '--last-days') {
      if (!/^[1-9]\d*$/.test(value)) throw new Error('--last-days must be a positive whole number');

      lastDays = Number(value);
    } else if (argument === '--repo') {
      if (!/^[^/\s]+\/[^/\s]+$/.test(value)) throw new Error('--repo must use owner/name format');

      options.repo = value;
    } else if (argument === '--type') {
      if (!COMPONENTS.includes(value as Component)) throw new Error('Unknown deployment component');

      if (!options.types.includes(value as Component)) options.types.push(value as Component);
    } else if (argument === '--change') {
      if (!/^[a-f\d]{7,40}$/i.test(value)) throw new Error('--change must be a commit SHA (7–40 hexadecimal characters)');

      options.change = value.toLowerCase();
    }
  }

  if (lastDays !== null) {
    if (hasStart || hasEnd) throw new Error('Cannot combine --last-days with --start or --end');
    const range = utcDayRange(lastDays);
    options.start = range.start;
    options.end = range.end;
  }

  if (!options.start) throw new Error('--start or --last-days is required');
  if (Date.parse(options.start) > Date.parse(options.end)) throw new Error('--start must not be after --end');
  if (options.types.length && options.branch !== 'main') throw new Error('--type requires --main');
  if (options.exclusive && !options.types.length) throw new Error('--exclusive requires --type');
  if (options.change && options.branch !== 'dev') throw new Error('--change requires --dev');

  return options;
}

/**
 * Computes inclusive UTC boundaries for the most recent completed calendar days ending yesterday.
 * @param days - Positive whole number of completed UTC days to include.
 * @example utcDayRange(7).end.endsWith('T23:59:59.999Z') // true
 */
function utcDayRange(days: number): { start: string; end: string } {
  const now = new Date();
  const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dayMs = 24 * 60 * 60 * 1000;
  const startDate = new Date(todayUtcMs - days * dayMs).toISOString().slice(0, 10);
  const endDate = new Date(todayUtcMs - dayMs).toISOString().slice(0, 10);
  return { start: `${startDate}T00:00:00Z`, end: `${endDate}T23:59:59.999Z` };
}

/**
 * Checks whether a date names a real UTC calendar day.
 * @param value - A proposed YYYY-MM-DD date, without a time or offset.
 * @todo Standardize date-only validation: https://github.com/shin0bi21/be-original/issues/1262
 * @example validDate('2024-02-29') // true
 * @example validDate('2026-02-30') // false
 */
function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

/**
 * Returns the CLI reference printed by --help.
 * @example usage().includes('--start YYYY-MM-DD') // true
 */
function usage(): string {
  return `Usage: npm run report:ci-history -- --start 2026-09-01
       npm run report:ci-history -- --last-days 7 --all --json
       npm run report:ci-history -- --start 2026-09-01 --dev
       npm run report:ci-history -- --start 2026-11-02 --end 2026-11-06 --dev --change 0a06f196b --all
       npm run report:ci-history -- --start 2026-09-01 --end 2026-09-30 --main --type frontend --exclusive

  --start YYYY-MM-DD  Inclusive start date (UTC). Required unless --last-days is set.
  --end YYYY-MM-DD    Inclusive end date; defaults to now.
  --last-days DAYS    Most recent completed UTC calendar days ending yesterday.
                      Cannot be combined with --start or --end.
  --repo OWNER/REPO   GitHub repository override; defaults to GITHUB_REPOSITORY or gh repo view.
  --json              Emit a versioned JSON snapshot (schemaVersion: 1) instead of text.
  --dev              Development PR checks only.
  --change SHA       Group development runs by exact commit ancestry. Requires --dev.
  --main             Production deployments only; default shows both views.
  --success          Successful attempts only; timings use first attempts (default).
  --failures         Failed attempts only; excludes cancellations.
  --all              All outcomes, including cancellations.
  --type COMPONENT   Deployment component; repeat to require multiple components. Requires --main.
  --exclusive        Require exactly the selected component combination.
  --help             Show this help.

Components: frontend, backend, migrations, infrastructure.
Migrations include backend; infrastructure includes all four components when matching --exclusive.
Deployments without component logs remain Unclassified and are excluded by component filters.

Requires authenticated GitHub CLI access (gh auth login). Dates select workflow creation time.
If GitHub's 1,000-run query limit is reached, narrow the date range.
--all shows success rate excluding cancellations. Outcome flags are mutually exclusive.
Development output includes job phases, full/related test groups, test counts, and per-attempt PR/head context.
Test scope follows the executed Vitest command, including full-suite fallbacks; absent evidence is unknown.
Timings exclude skipped steps. Setup/other includes job overhead and unclassified steps.
Use explicit start/end dates and a commit SHA for repeatable comparisons; GitHub history remains live.
Squash source PRs may contain equivalent changes without containing the squash merge commit.
No matches exits successfully.`;
}

// Read-only GitHub collection

/**
 * Collects completed development PR checks and production deployment attempts with job timings.
 * Rejects on API or JSON failures and queries over 1,000 runs; unavailable logs retain timings.
 * @param repository - GitHub owner/repository name accessible to the request client.
 * @param options - Validated date and outcome filters from parseArgs; component filtering occurs in filterRuns.
 * @param request - Read-only API client returning raw text, or JSON page arrays for paginated requests.
 * @returns Matching attempt records; production durations and outcomes describe the deployment job.
 * @example await collectHistory('example/project', parseArgs(['--start', '2026-09-01', '--main']))
 */
export async function collectHistory(repository: string, options: Options, request: Request = github): Promise<Run[]> {
  const base = `repos/${repository}`;
  const range = encodeURIComponent(`${options.start}..${options.end}`);
  const branches: Branch[] = options.branch ? [options.branch] : ['dev', 'main'];
  const records: Run[] = [];
  const pullRequests = new Map<number, PullRequest>();
  const changeComparisons = new Map<string, Promise<boolean>>();

  let changeSha: string | null = null;
  if (options.change) {
    const commit = JSON.parse(await request(`${base}/commits/${options.change}`)) as { sha: string };
    changeSha = commit.sha;
  }

  for (const branch of branches) {
    const endpoint = branch === 'dev'
      ? `${base}/actions/workflows/ci.yml/runs?event=pull_request`
      : `${base}/actions/runs?event=push&branch=main`;
    const pages = JSON.parse(await request(`${endpoint}&status=completed&created=${range}&per_page=100`, true)) as Array<{
      total_count: number; workflow_runs: Workflow[];
    }>;
    if (pages[0]?.total_count > 1000) {
      throw new Error('GitHub limits this query to 1,000 runs. Use a narrower date range.');
    }

    let workflows = pages.flatMap(page => page.workflow_runs);
    if (branch === 'dev' && workflows.length) {
      const pullPages = JSON.parse(await request(`${base}/pulls?base=develop&state=all&per_page=100`, true)) as PullRequest[][];
      const prs = pullPages.flat();
      // GitHub can omit PR associations after merging; match the branch within its PR lifetime.
      workflows = workflows.filter(run => {
        const associated = prs.find(pr => run.pull_requests.some(link => link.number === pr.number));
        const matching = associated ?? prs.find(pr => pr.head.ref === run.head_branch
          && pr.created_at <= run.created_at && (!pr.closed_at || run.created_at <= pr.closed_at));
        if (!matching) return false;

        pullRequests.set(run.id, matching);
        return true;
      });
    }

    const attempts = workflows.flatMap(workflow => Array.from(
      { length: workflow.run_attempt },
      (_, index) => ({ workflow, attempt: index + 1 }),
    ));
    for (let offset = 0; offset < attempts.length; offset += 6) {
      const batch = await Promise.all(attempts.slice(offset, offset + 6).map(
        ({ workflow, attempt }) => collectAttempt(workflow, attempt, {
          base, branch, options, request, changeSha,
          pullRequest: pullRequests.get(workflow.id), changeComparisons,
        }),
      ));
      records.push(...batch.filter((run): run is Run => run !== null));
    }
  }

  return records.sort(compareRuns);
}

/**
 * Reads GitHub through the authenticated gh CLI without saving files; command failures reject.
 * @param endpoint - GitHub API path, including any query parameters.
 * @param paginate - Whether to collect every page into a JSON array of page responses.
 * @returns Raw response text, or slurped JSON pages when pagination is enabled.
 * @example await github('repos/example/project/actions/runs?per_page=100', true) // JSON pages
 */
async function github(endpoint: string, paginate: boolean = false): Promise<string> {
  // Preserve terminal-formatted logs so Vitest summary parsing sees raw output.
  const flags = paginate ? ['--paginate', '--slurp'] : ['--allow-escape-sequences'];
  const { stdout } = await execute('gh', ['api', ...flags, endpoint], { maxBuffer: 128 * 1024 * 1024 });
  return stdout;
}

/**
 * Collects one attempt's phases, test evidence, ancestry, or deployment flags.
 * Missing logs (HTTP 404/410) retain timings with unknown details; other API failures reject.
 * @param workflow - Completed run carrying the latest attempt number and original creation time.
 * @param attempt - One-based attempt number, no greater than workflow.run_attempt.
 * @param context - Explicit branch, filters, PR metadata, and shared ancestry requests.
 * @returns An attempt record, or null for an excluded outcome or absent deployment job.
 * @example await collectAttempt(workflow, 1, context) // First attempt, even when the latest run is a rerun.
 */
async function collectAttempt(workflow: Workflow, attempt: number, context: AttemptContext): Promise<Run | null> {
  const { base, branch, options, request, changeSha, pullRequest, changeComparisons } = context;

  const endpoint = `${base}/actions/runs/${workflow.id}/attempts/${attempt}`;
  const details: Workflow = attempt === workflow.run_attempt
    ? workflow : JSON.parse(await request(endpoint));
  const pages = JSON.parse(await request(`${endpoint}/jobs?per_page=100`, true)) as Array<{ jobs: Job[] }>;
  const jobs = pages.flatMap(page => page.jobs).filter(job => job.conclusion !== 'skipped');
  const deployment = branch === 'main' ? jobs.find(job => job.name === 'Deploy to Lightsail') : undefined;
  if (branch === 'main' && !deployment) return null;

  const measured = deployment ? [deployment] : jobs;
  const starts = measured.flatMap(job => job.started_at ? [Date.parse(job.started_at)] : []);
  const ends = measured.flatMap(job => job.completed_at ? [Date.parse(job.completed_at)] : []);
  const start = starts.length ? Math.min(...starts) : Date.parse(details.run_started_at);
  const end = ends.length ? Math.max(...ends) : start;

  const conclusion = deployment ? deployment.conclusion ?? details.conclusion : details.conclusion;
  const record: Run = {
    runId: workflow.id,
    branch,
    group: branch === 'dev' ? 'CI' : 'Unclassified',
    attempt,
    conclusion,
    createdAt: workflow.created_at,
    durationSeconds: Math.max(0, (end - start) / 1000),
  };
  if (branch === 'dev') {
    record.queueSeconds = attempt === 1 ? Math.max(0, (start - Date.parse(workflow.created_at)) / 1000) : null;
    record.runnerSeconds = jobs.reduce((total, job) => total + (elapsedSeconds(job) ?? 0), 0);
  }

  // Skip excluded attempts before downloading logs or ancestry evidence.
  const created = Date.parse(record.createdAt);
  if (created < Date.parse(options.start) || created > Date.parse(options.end)
    || !matchesOutcome(record.conclusion, options.outcome)) {
    return null;
  }

  if (branch === 'dev') {
    record.headSha = workflow.head_sha;
    if (pullRequest) record.pullRequest = { number: pullRequest.number, title: pullRequest.title };
    if (changeSha) {
      record.containsChange = null;
      if (workflow.head_sha) {
        const headSha = workflow.head_sha;
        let comparison = changeComparisons.get(headSha);
        if (!comparison) {
          comparison = requestComparison(`${base}/compare/${changeSha}...${headSha}`, request);
          changeComparisons.set(headSha, comparison);
        }
        record.containsChange = await comparison;
      }
      record.group = changeGroup(record);
    }

    record.jobs = await Promise.all(jobs.map(async job => {
      const timing = jobTiming(job);
      if (timing.tests) {
        const log = await optionalLog(`${base}/actions/jobs/${job.id}/logs`, request);
        timing.tests = testSummary(log, timing.tests.component);
      }
      return timing;
    }));
  }

  if (deployment) {
    const log = await optionalLog(`${base}/actions/jobs/${deployment.id}/logs`, request);
    if (log !== null) record.flags = deploymentFlags(log);
    if (record.flags) {
      const flags = record.flags;
      if (flags.infrastructure) {
        record.group = 'full';
      } else {
        const selected = COMPONENTS.filter(component => component !== 'infrastructure' && flags[component]);
        record.group = selected.length === 1 ? `${selected[0]}-only` : selected.join('+') || 'no-production-change';
      }
    }
  }

  return record;
}

/**
 * Measures elapsed seconds for a completed job or step; absent timestamps remain unknown.
 * @param item - GitHub timestamps in ISO format, including skipped or incomplete steps.
 * @example elapsedSeconds({ started_at: null, completed_at: null }) // null
 */
function elapsedSeconds(item: Pick<Step, 'started_at' | 'completed_at'>): number | null {
  if (!item.started_at || !item.completed_at) return null;
  return Math.max(0, (Date.parse(item.completed_at) - Date.parse(item.started_at)) / 1000);
}

// Shared attempt filtering and ordering

/**
 * Selects attempts by inclusive creation date, branch, outcome, and deployment components without mutation.
 * Exclusive matching includes backend for migrations and all components for infrastructure.
 * @param runs - Collected attempts with component flags when available.
 * @param options - Validated filters; attempts without flags cannot match component filters.
 * @example filterRuns([], parseArgs(['--start', '2026-09-01'])) // []
 */
export function filterRuns(runs: Run[], options: ReportFilters): Run[] {
  const selected = new Set(options.types);
  const expected: Record<Component, boolean> = {
    frontend: selected.has('frontend') || selected.has('infrastructure'),
    backend: selected.has('backend') || selected.has('migrations') || selected.has('infrastructure'),
    migrations: selected.has('migrations') || selected.has('infrastructure'),
    infrastructure: selected.has('infrastructure'),
  };
  const start = Date.parse(options.start);
  const end = Date.parse(options.end);

  return runs.filter(run => {
    const started = Date.parse(run.createdAt);
    if (started < start || started > end) return false;
    if (options.branch && run.branch !== options.branch) return false;
    if (!matchesOutcome(run.conclusion, options.outcome)) return false;
    if (!selected.size) return true;
    if (options.exclusive) return COMPONENTS.every(component => run.flags?.[component] === expected[component]);
    return options.types.every(component => run.flags?.[component]);
  });
}

/**
 * Checks whether an attempt conclusion satisfies the selected outcome filter.
 * Cancellations match only 'all', never 'success' or 'failures'.
 * @param conclusion - GitHub workflow or deployment conclusion.
 * @param outcome - Selected CLI outcome filter.
 * @example matchesOutcome('cancelled', 'failures') // false
 */
function matchesOutcome(conclusion: string, outcome: Options['outcome']): boolean {
  if (outcome === 'success') return conclusion === 'success';
  if (outcome === 'failures') return conclusion !== 'success' && conclusion !== 'cancelled';
  return true;
}

/**
 * Orders attempts chronologically, breaking ties by run ID and attempt number.
 * @param left - First attempt record.
 * @param right - Second attempt record.
 * @example [run2, run1].sort(compareRuns) // [run1, run2]
 */
function compareRuns(left: Run, right: Run): number {
  return left.createdAt.localeCompare(right.createdAt)
    || left.runId - right.runId
    || left.attempt - right.attempt;
}

/**
 * Checks commit ancestry using GitHub's resolved comparison, rather than merge dates.
 * @param endpoint - Comparison with the target commit as base and run head as head.
 * @param request - Read-only GitHub client; API failures reject.
 * @example await requestComparison('repos/example/project/compare/abc...def', request) // true when def contains abc
 */
async function requestComparison(endpoint: string, request: Request): Promise<boolean> {
  const comparison = JSON.parse(await request(endpoint)) as { status: string };
  if (!['ahead', 'identical', 'behind', 'diverged'].includes(comparison.status)) {
    throw new Error(`Unknown GitHub comparison status: ${comparison.status}`);
  }

  return comparison.status === 'ahead' || comparison.status === 'identical';
}

/**
 * Labels a run's ancestry evidence without treating missing metadata as a pre-change run.
 * @param run - Development attempt collected with --change.
 * @example changeGroup({ containsChange: null }) // 'Unknown ancestry'
 */
function changeGroup(run: Pick<Run, 'containsChange'>): string {
  if (run.containsChange === true) return 'Contains commit';
  if (run.containsChange === false) return 'Lacks commit';
  return 'Unknown ancestry';
}

/**
 * Partitions job time by named step responsibility, preserving overhead in setup/other.
 * @param job - One non-skipped job, with its attempt-specific steps.
 * @example jobTiming(job).testSeconds // Sum of executed test-step seconds, never skipped steps
 */
function jobTiming(job: Job): JobTiming {
  const initialSeconds = job.steps ? 0 : null;
  const timing: JobTiming = {
    name: job.name, conclusion: job.conclusion, durationSeconds: elapsedSeconds(job),
    testSeconds: initialSeconds, buildSeconds: initialSeconds, checkSeconds: initialSeconds, otherSeconds: null,
  };

  for (const step of job.steps ?? []) {
    if (step.conclusion === 'skipped') continue;
    const seconds = elapsedSeconds(step);
    let metric: 'testSeconds' | 'buildSeconds' | 'checkSeconds' | null = null;
    if (TEST_STEP_NAMES.has(step.name)) metric = 'testSeconds';
    else if (/^Build\b/.test(step.name)) metric = 'buildSeconds';
    else if (CHECK_STEP_PREFIXES.some(prefix => step.name.startsWith(prefix))) {
      metric = 'checkSeconds';
    }
    if (metric) {
      const previousSeconds = timing[metric];
      timing[metric] = seconds === null || previousSeconds === null ? null : previousSeconds + seconds;
    }
  }

  if (timing.durationSeconds !== null && timing.testSeconds !== null && timing.buildSeconds !== null && timing.checkSeconds !== null) {
    timing.otherSeconds = Math.max(0, timing.durationSeconds - timing.testSeconds - timing.buildSeconds - timing.checkSeconds);
  }

  let component: 'backend' | 'frontend' | null = null;
  if (job.name === 'Backend — Typecheck, Migrate & Test') component = 'backend';
  if (job.name === 'Frontend — Typecheck & Build') component = 'frontend';
  if (component) timing.tests = { component, mode: 'unknown', suites: null, cases: null, logAvailable: false };
  return timing;
}

/**
 * Reads a job log, retaining unavailable/expired logs as missing evidence.
 * @param endpoint - GitHub job-log endpoint.
 * @param request - Read-only client; errors other than HTTP 404/410 reject.
 * @example await optionalLog('repos/example/project/actions/jobs/1/logs', request) // null for expired logs
 */
async function optionalLog(endpoint: string, request: Request): Promise<string | null> {
  try {
    return await request(endpoint);
  } catch (error) {
    if (error instanceof Error && /HTTP (404|410)/.test(error.message)) return null;
    throw error;
  }
}

/**
 * Extracts actual test scope and the last runner totals from Vitest output.
 * Command evidence overrides planned MODE values, which can fall back to full execution.
 * @param log - Attempt-specific job output; null means expired or unavailable.
 * @param component - Runner owner, determining which command forms to accept.
 * @example testSummary('> vitest run\n Tests  12 passed (12)', 'backend').mode // 'full'
 */
function testSummary(log: string | null, component: 'backend' | 'frontend'): TestSummary {
  const result: TestSummary = {
    component, mode: 'unknown', suites: null, cases: null, logAvailable: log !== null,
  };
  if (log === null) return result;

  const clean = stripVTControlCharacters(log);
  const runners = component === 'backend' ? ['vitest run', 'vitest related'] : ['vitest run'];
  const commands = [...clean.matchAll(/> (vitest run|vitest related)([^\r\n]*)/g)]
    .filter(match => runners.includes(match[1]));
  const command = commands.at(-1);
  if (command) {
    const argumentsText = command[2].trim();
    const related = command[1] === 'vitest related' || /--changed\b/.test(argumentsText);
    // Positional paths or unrecognized flags cannot establish a full-suite run.
    const full = argumentsText === '';
    if (related) result.mode = 'related';
    else if (full) result.mode = 'full';
  }

  const suites = [...clean.matchAll(/Test Files[^\r\n]*?\((\d+)\)/g)].at(-1);
  const cases = [...clean.matchAll(/\bTests\s+[^\r\n]*?\((\d+)\)/g)].at(-1);
  if (suites) result.suites = Number(suites[1]);
  if (cases) result.cases = Number(cases[1]);
  return result;
}

/**
 * Reads the last printed value for each deployment component, ignoring letter case.
 * @param log - Deployment job output containing component: true/false lines.
 * @returns All four flags, or undefined if any component has no printed value.
 * @example deploymentFlags('Frontend: true') // undefined: three components are missing
 */
function deploymentFlags(log: string): Run['flags'] {
  const flags = {} as Record<Component, boolean>;
  for (const component of COMPONENTS) {
    const matches = [...log.matchAll(new RegExp(String.raw`\b${component}:\s*(true|false)\b`, 'gi'))];
    if (!matches.length) return undefined;
    flags[component] = matches.at(-1)![1].toLowerCase() === 'true';
  }
  return flags;
}

// Outcome counts and separate success/failure timing tables

/**
 * Builds the filtered text report with separate successful first-attempt and failed-attempt timings.
 * @param history - Collected attempts; successful reruns count toward outcomes but not timing summaries.
 * @param options - Validated report filters; --all includes a success rate excluding cancellations.
 * @returns Display text, including a no-match message for each empty branch view.
 * @example renderReport([], parseArgs(['--start', '2026-09-01', '--dev'])).includes('No completed attempts match.') // true
 */
export function renderReport(history: Run[], options: ReportFilters): string {
  const runs = filterRuns(history, options).sort(compareRuns);
  const lines = [`CI history: ${options.start} → ${options.end}`];
  if (options.change) {
    lines.push(`Change: ${options.change} (exact commit ancestry, not merge date or patch equivalence)`);
    lines.push('Squash source PRs can contain equivalent changes while lacking the merge commit.');
  }

  for (const branch of options.branch ? [options.branch] : ['dev', 'main'] as const) {
    const selected = runs.filter(run => run.branch === branch);
    lines.push('', branch === 'dev' ? 'Development PR checks' : 'Production deployments');
    if (branch === 'main') {
      const unknown = filterRuns(history, { ...options, types: [], exclusive: false })
        .filter(run => run.branch === 'main' && !run.flags).length;
      if (unknown) lines.push(`${unknown} attempts lack component details; component filters exclude them.`);
    }
    if (!selected.length) {
      lines.push('No completed attempts match.');
      continue;
    }

    const successes = selected.filter(run => run.conclusion === 'success');
    const cancelled = selected.filter(run => run.conclusion === 'cancelled').length;
    const failed = selected.filter(run => run.conclusion !== 'success' && run.conclusion !== 'cancelled');
    const reruns = selected.filter(run => run.attempt > 1).length;
    lines.push(`${selected.length} attempts; ${successes.length} successful; ${reruns} reruns`);
    if (options.outcome === 'all') {
      const completed = selected.length - cancelled;
      const rate = completed ? `${(successes.length / completed * 100).toFixed(1)}%` : 'unavailable (no completed attempts)';
      lines.push(`${failed.length} failed; ${cancelled} cancelled; success rate: ${rate}`);
    }

    const timingGroups: Array<[string, Run[]]> = [
      ['Successful first-attempt timings:', successes.filter(run => run.attempt === 1)],
      ['Failed attempt timings (may end early):', failed],
    ];
    for (const [label, timed] of timingGroups) {
      if (!timed.length) continue;
      lines.push(label);
      lines.push(...table(timingRows(timed)));
      if (branch === 'dev') lines.push(...developmentTimings(timed, options));
    }

    if (branch === 'dev') lines.push(...developmentAttempts(selected, options));
  }

  return lines.join('\n');
}

/**
 * Calculates display rows for each timing cohort without assembling the report sections.
 * @param runs - Nonempty attempts from one outcome group; successful reruns are excluded by the caller.
 * @returns Header and data rows with elapsed, queue, and runner summaries.
 * @example timingRows(runs)[0][0] // 'Group'
 */
function timingRows(runs: Run[]): string[][] {
  const metrics = (['queueSeconds', 'runnerSeconds'] as const).filter(key => runs.some(run => run[key] != null));
  const metricHeaders = metrics.map(key => key === 'queueSeconds' ? 'Queue median' : 'Runner median');
  const rows = [['Group', 'Runs', 'Mean', 'Median', 'Range', ...metricHeaders]];

  for (const group of [...new Set(runs.map(run => run.group))].sort()) {
    const matching = runs.filter(run => run.group === group);
    const values = matching.map(run => run.durationSeconds);
    const meanSeconds = values.reduce((sum, value) => sum + value, 0) / values.length;
    const range = `${duration(Math.min(...values))}–${duration(Math.max(...values))}`;
    rows.push([
      group,
      String(values.length),
      duration(meanSeconds),
      duration(median(values)),
      range,
      ...metrics.map(key => duration(completeMedian(matching.map(run => run[key])))),
    ]);
  }

  return rows;
}

/**
 * Formats a duration rounded to whole seconds, omitting zero seconds after whole minutes.
 * @param seconds - Non-negative finite duration, or null when the metric is unavailable.
 * @example duration(65) // '1m 05s'
 * @example duration(null) // '—'
 */
function duration(seconds: number | null): string {
  if (seconds === null) return '—';

  const rounded = Math.round(seconds);
  if (rounded < 60) return `${rounded}s`;

  const remaining = rounded % 60;
  return `${Math.floor(rounded / 60)}m${remaining ? ` ${String(remaining).padStart(2, '0')}s` : ''}`;
}

/**
 * Computes the median only when every expected value is present; otherwise returns null.
 * @param values - Timing values where null or undefined marks a missing measurement.
 * @example completeMedian([10, 40]) // 25
 * @example completeMedian([10, null]) // null
 */
function completeMedian(values: Array<number | null | undefined>): number | null {
  const present = values.filter((value): value is number => value != null);
  return present.length === values.length && present.length > 0 ? median(present) : null;
}

/**
 * Computes the median without changing the supplied values.
 * @param values - Nonempty collection of finite timing values in the same units.
 * @example median([10, 40]) // 25
 */
function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Formats caller-ordered rows as an aligned CLI table.
 * @param rows - Header followed by equally sized display rows.
 * @example table([['Runs'], ['2']]) // ['Runs', '2']
 */
function table(rows: string[][]): string[] {
  const widths = rows[0].map((_, index) => Math.max(...rows.map(row => row[index].length)));
  return rows.map(row => row.map((cell, index) => cell.padEnd(widths[index])).join(' | ').trimEnd());
}

/**
 * Summarizes job phases separately by job, actual suite scope, and commit ancestry.
 * @param runs - Successful first attempts or failed attempts, never a mixture of outcomes.
 * @param options - Determines whether to split by commit ancestry.
 * @example developmentTimings([], options) // []
 */
function developmentTimings(runs: Run[], options: ReportFilters): string[] {
  const groups = new Map<string, JobTiming[]>();
  for (const run of runs) {
    for (const job of run.jobs ?? []) {
      const cohort = options.change ? `${changeGroup(run)} / ` : '';
      const mode = job.tests ? ` / ${job.tests.mode}` : '';
      const key = `${cohort}${job.name}${mode}`;
      const group = groups.get(key) ?? [];
      group.push(job);
      groups.set(key, group);
    }
  }
  if (!groups.size) return [];

  const rows = [['Job / scope', 'N', 'Job median', 'Tests median', 'Build median', 'Checks median', 'Setup/other median', 'Suites range (N)', 'Cases range (N)']];
  for (const key of [...groups.keys()].sort()) {
    const jobs = groups.get(key)!;
    const metrics = (['durationSeconds', 'testSeconds', 'buildSeconds', 'checkSeconds', 'otherSeconds'] as const)
      .map(metric => duration(completeMedian(jobs.map(job => job[metric]))));
    const counts = (['suites', 'cases'] as const).map(metric => {
      const values = jobs.map(job => job.tests?.[metric]).filter((value): value is number => value != null);
      if (!values.length) return '— (0)';
      return `${Math.min(...values)}–${Math.max(...values)} (${values.length})`;
    });
    rows.push([key, String(jobs.length), ...metrics, ...counts]);
  }

  return ['', 'Job phases (seconds are runner time; medians do not sum to wall time):', ...table(rows)];
}

/**
 * Prints exact run, PR, commit, scope, and count evidence for every selected attempt.
 * @param runs - Attempts already sorted by creation time, run ID, and attempt number.
 * @param options - Determines whether to include commit ancestry.
 * @example developmentAttempts([], options) // []
 */
function developmentAttempts(runs: Run[], options: ReportFilters): string[] {
  if (!runs.some(run => run.jobs)) return [];

  const lines = ['', 'Attempt evidence (unknown means missing or unrecognized log evidence):'];
  for (const run of runs) {
    const pr = run.pullRequest ? `PR #${run.pullRequest.number}` : 'PR unknown';
    const ancestry = options.change ? ` | ${changeGroup(run)}` : '';
    lines.push(`${run.createdAt} | run ${run.runId}/${run.attempt} | ${run.conclusion} | ${pr} | head ${run.headSha ?? 'unknown'}${ancestry}`);
    if (run.pullRequest?.title) lines.push(`  ${stripVTControlCharacters(run.pullRequest.title).replace(/[\r\n]/g, ' ')}`);

    const testJobs = (run.jobs ?? [])
      .filter((job): job is JobTiming & { tests: TestSummary } => job.tests !== undefined)
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const job of testJobs) {
      const logStatus = job.tests.logAvailable ? '' : ' | log unavailable';
      lines.push(`  ${job.tests.component}: ${job.tests.mode} | job ${job.conclusion} | tests ${duration(job.testSeconds)} | suites ${job.tests.suites ?? 'unknown'} | cases ${job.tests.cases ?? 'unknown'}${logStatus}`);
    }
  }
  return lines;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
