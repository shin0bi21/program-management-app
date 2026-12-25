# Continuous Integration

Required GitHub checks are the merge gate. Open the pull request's **Checks**
section to inspect its results; use [Testing](testing.md#choose-a-runner) to
choose the local equivalent of a failed check.

Feature work enters `develop` through a pull request. Production releases use a
separately authorized pull request from `develop` to `main`; direct feature
pull requests to `main` are rejected. See [Shipping](../../../.agents/skills/04-ship-changes/SKILL.md) for feature delivery
and the privately maintained production runbooks for releases.

## Workflow Topology

| Workflow | Trigger | Responsibility | Merge role |
|---|---|---|---|
| [CI](../../../.github/workflows/ci.yml) | Pull requests to `develop` or `main` | Merge-path policy, changed-path classification, affected static and migration-history checks, backend/frontend verification, and conditional production validation | Required merge gate |
| [Playwright](../../../.github/workflows/playwright.yml) | Weekly schedule; manual dispatch | Real-browser component behavior and failure traces | Separate browser signal, not part of ordinary PR CI |
| [CI History Report](../../../.github/workflows/ci-history-report.yml) | Weekly schedule (Mondays 03:00 UTC); manual dispatch | Collects prior 7 full UTC days (`--all --json`), writes the text summary to the job summary, and uploads `.json`/`.txt` artifacts (90-day retention) | Separate reporting workflow; not part of PR CI or deployment |
| [Documentation](../../../.github/workflows/docs.yml) | Pull requests to `develop` or `main` changing `docs/`, the root README, or the docs workflow | Starlight static build and search index | Separate docs validation; no publishing or application deployment |
| [Deploy Production](../../../.github/workflows/deploy.yml) | Push to `main` | Production synchronization, deployment, and public-route verification | Deployment only; never implied by feature shipping |

## Pull-Request Execution Graph

For pull requests to `develop`, the main CI workflow classifies the diff once, then runs independent selected work concurrently:

```text
change classification
  ├── static and migration-history checks
  ├── related or full backend verification
  ├── related or full frontend tests + build
  └── conditional production image and Compose validation
```

Release pull requests to `main` run `Enforce develop → main only`, both production
image builds, and Compose validation. They skip static checks and backend
and frontend verification: changes have already passed the selected checks on
pull requests into protected `develop`. Compose validation runs independently of
the skipped quality job. Keeping branch enforcement in its own job gives branch
protection a stable required-check identity.

[`scripts/ci/select-tests.ts`](../../../scripts/ci/select-tests.ts) selects checks
for GitHub Actions and the local changed-suite runner.

Production images use application-local build contexts (`backend/` and `frontend/`),
with each application's Dockerfile and `.dockerignore`. The frontend build mounts
`backend/src/` through a named `backend-source` build context so feature and shared
contract imports resolve.

### Changed-Path Routing

The shared selector applies these rules locally and in CI:

- Documentation-only changes skip paid application jobs.
- Documentation and Starlight changes run the separate docs workflow. Its Node 24
  install and build use `docs/package-lock.json`, independently of app dependencies.
- Repository automation changes run static checks.
- Root script TypeScript configuration runs static checks. Each application owns its compiler settings; changing an application TypeScript config runs its full suite and production image build.
- Backend source and test paths select related tests through Vitest's dependency graph (`vitest related`).
- Shared test setup, database changes, dependencies, configuration, other backend inputs, and deleted graph inputs run the full backend suite.
- Frontend source changes use Vitest's dependency graph to select changed owners and importing consumers; dependency, configuration, and runner changes run all frontend tests.
- Changes in feature `contracts/` directories and `backend/src/common/contracts/` follow the backend rules and also run the full frontend suite and frontend image build.
- Changed production inputs select deployment planning, image builds, and Compose validation.
- Unrecognized paths on pull requests to `develop` fail closed to the full local application plan until deliberately classified.

Jobs use job-level conditions rather than workflow path filters so required check names remain present while unrelated application runners are skipped. Local changed-suite selection still includes application checks when comparing against `main`.

## Quality Checks

The quality job runs `bash -n` and `shellcheck` on `scripts/**/*.sh`,
`npm run lint`, `npm run typecheck`, the
[migration history check](../../../scripts/ci/check-migrations.ts), and
[deployment planning tests](../../../scripts/ci/test-deploy.sh). Within the
static checks, [ESLint](../../../eslint.config.js) enforces import direction,
centralized frontend HTTP, modal contracts, cursor sort keys, reference-label
ownership, data-service transactions, banned focused/skipped test markers, and
[backend feature layout](../../backend/README.md#feature-structure). See
[eslint.config.js](../../../eslint.config.js) for the full rule set. These
checks do not enforce all architecture conventions or require test files.

## Diagnose a Failed Check

1. Open the failed job and step in **Checks** or **Actions**.
2. Run its [repository test runner](testing.md#choose-a-runner). For migration,
   generated-type, build, image, Compose, or nginx failures, use the exact
   command in the failed workflow step. [Start the Containers](../setup/04-containers.md)
   covers containers and dependencies; [Database](../../backend/01-database.md#apply-local-migrations)
   owns migration commands.
3. Push a fix for a reproducible failure. Use **Re-run failed jobs** for an
   infrastructure or transient failure after confirming the commit has not
   changed.

Scheduled Playwright runs retain failure traces for 14 days. Deployment failures
and reruns belong to the privately maintained production runbooks.

## Required Checks

Repository rulesets require a pull request for both integration branches:

| Target | Required checks | Merge constraint |
|---|---|---|
| `develop` | `Lint & Shell Analysis`; `Backend — Typecheck, Migrate & Test`; `Frontend — Typecheck & Build` | Ship reviewed feature concerns here |
| `main` | `Enforce develop → main only`; `Production Compose Validation`; `Backend Production Image`; `Frontend Production Image`; the three standard CI identities remain present but skip execution | Source must be `develop`; use a regular merge commit so `develop` remains in production history |

Repository admins may bypass `develop-protection-config` for trivial direct fixes
(for example, spacing or formatting tweaks); see
[Push Trivial Fixes Directly to `develop`](#push-trivial-fixes-directly-to-develop).
Keep normal feature work on PRs so releases inherit PR-validated changes.

### `develop-protection-config` Ruleset

GitHub repository ruleset `develop-protection-config` (ID `20613805`, active)
applies to `refs/heads/develop`:

| Setting | Value |
|---|---|
| Rules | Block deletion; block non-fast-forward (force) pushes; require a PR (`0` required approvals; `merge`, `squash`, or `rebase` allowed); require extra approval for unattributed changes |
| Required checks | `Lint & Shell Analysis`; `Backend — Typecheck, Migrate & Test`; `Frontend — Typecheck & Build` (strict: branch must be up to date) |
| Bypass actors | Repository Admin role (`actor_id: 5`, `actor_type: RepositoryRole`, `bypass_mode: always`) |

### Push Trivial Fixes Directly to `develop`

Use this only for trivial, low-risk edits (such as spacing or formatting).
Normal changes go through a PR because release PRs (`develop` → `main`) skip
lint, typecheck, and test jobs.

**Prerequisites:** repository admin access, a clean working tree (or only the
intended trivial edit), and local dependencies installed for `npm run lint`.

1. **Check the current branch.** Run from the repository root:

   ```bash
   git branch --show-current
   ```

   If the output is not `develop`, switch to it:

   ```bash
   git checkout develop
   ```

2. **Make sure `develop` is up to date.** Pull fast-forward only so you do not
   create an accidental merge commit:

   ```bash
   git pull --ff-only origin develop
   ```

   If this fails because local `develop` has diverged, stop and inspect
   `git status` and `git log --oneline -5` before continuing.

3. **Make the edit and run lint.** Check formatting and ESLint rules locally
   before committing (since no PR CI will run on this push):

   ```bash
   npm run lint
   ```

   Fix any reported issues before continuing. If you touched code or tests
   beyond whitespace/comments, run the matching check from
   [Testing](testing.md#choose-a-runner) or use a normal PR instead.

4. **Review the exact diff and status.** Confirm only the intended file and
   lines changed:

   ```bash
   git status
   git diff --check
   git diff
   ```

5. **Stage and commit the change.** Stage only the intended file(s):

   ```bash
   git add path/to/file
   git commit -m "Short description of the fix"
   ```

6. **Push directly to `develop`.** No special flag is needed; GitHub checks
   your admin role automatically:

   ```bash
   git push origin develop
   ```

   **Expected result:** GitHub accepts the push and prints a bypass notice:

   ```text
   remote: Bypassed rule violations for refs/heads/develop:
   remote: - Changes must be made through a pull request.
   remote: - 3 of 3 required status checks are expected.
   ```

   **If rejected:**
   - **Non-fast-forward / fetch first:** someone pushed while you were editing;
     run `git pull --rebase origin develop`, re-run `npm run lint`, and push again.
   - **Rule violation without bypass:** confirm you are authenticated as a
     repository admin (`gh auth status`) and that `develop-protection-config`
     still lists the admin bypass actor.

7. **Verify the repo is clean and synced:**

   ```bash
   git status -sb
   ```

   Expected output: `## develop...origin/develop` with no uncommitted or ahead
   commits.

## Change CI

| Owner | Responsibility |
|---|---|
| `.github/workflows/` | Jobs, services, permissions, caching, artifacts, and triggers |
| `scripts/ci/` | Changed-path classification, static and migration-history checks, and deployment safety tests |
| Package scripts | Framework commands |

A wrapper is useful when it provides a shared command, prepares the environment,
or normalizes the working directory. Avoid wrappers that only rename another
repository wrapper.

Before changing CI:

1. Identify the required gate and all scheduled, push, manual, and deployment consumers.
2. Preserve required-check names and reproducible commands for locally relevant checks.
3. Check permissions, timeouts, concurrency cancellation, cache inputs, dependency edges, and conditional jobs.
4. Run `bash -n` and ShellCheck for changed shell scripts, static checks, and affected suites.
5. Inspect the first GitHub run at job level; local checks cannot fully verify triggers, services, permissions, caches, or rulesets.
6. Update this guide when workflow ownership, routing, gates, or operation changes.

Use the [CI history report](../../../scripts/reports/ci-history-report.ts) to
compare check timings, runner consumption, and reliability across comparable runs.

## Dependency Updates

[Dependabot](../../../.github/dependabot.yml) opens weekly updates targeting
`develop` for root, backend, frontend, and docs npm packages, GitHub Actions, and
Docker images. Dependency Review and CodeQL workflows are not configured;
any future scans should remain outside the production deployment path.
