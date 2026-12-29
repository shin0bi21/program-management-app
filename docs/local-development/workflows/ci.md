# Continuous Integration

Every change reaches `develop` through a pull request, and GitHub runs checks on
it before it can merge. You don't run CI yourself: open the pull request, read
the results, and fix anything that fails.

This guide walks you through what happens after you open a pull request, how to
fix a failed check, and when it can merge.

## Step 1: Open a Pull Request to `develop`

Push your branch and open a pull request into `develop`. Feature work always
targets `develop`; pull requests into `main` are only for releases, and CI rejects
any that don't come from `develop`.

## Step 2: CI Picks the Checks

CI looks at which files you changed and runs only the checks they affect:

| You changed | CI runs |
|---|---|
| Only docs | The docs build; application checks are skipped |
| Scripts or CI files | Lint and type checks |
| Backend code | Backend tests related to your files |
| Backend database, setup, or dependencies | The full backend suite |
| Frontend code | Frontend tests related to your files, plus the build |
| A `contracts/` file | Backend tests plus the full frontend suite and build |
| Compose, nginx, or deploy files | A [deploy rehearsal](#the-deploy-rehearsal), production image builds, and Compose validation |
| Anything CI doesn't recognize | Everything |

`scripts/ci/select-tests.ts` makes these choices. Skipped checks still show as
passed, so the required list is always complete.

## Step 3: Read the Results

Open the **Checks** tab on the pull request. These three must pass before it can
merge:

| Check | Runs |
|---|---|
| `Lint & Shell Analysis` | ESLint, type checks, shell script checks, migration history, deploy planning tests |
| `Backend — Typecheck, Migrate & Test` | Backend type check, migrations on a fresh database, backend tests |
| `Frontend — Typecheck & Build` | Frontend type check, tests, and production build |

The branch must also be up to date with `develop`.

## Step 4: Fix a Failed Check

1. Open the failed check and find the step that failed.
2. Run the same check locally with its command from
   [Testing](testing.md#step-3-run-the-checks). For an image build or Compose
   failure, copy the exact command from the failed step.
3. Push the fix, and CI runs again.

If the failure looks like a GitHub hiccup (a timeout or a network error) and your
code hasn't changed, use **Re-run failed jobs** instead.

## Step 5: Merge

Once the required checks pass, merge the pull request into `develop`.

Releases are a separate pull request from `develop` to `main`, merged with a
regular merge commit. It runs only the deploy rehearsal, production image builds,
and Compose validation, because every change in it already passed on `develop`.
Merging into `main` deploys to production.

### The Deploy Rehearsal

`Deploy Rehearsal` runs the real deploy script on a temporary machine, so a broken
deploy is caught before it reaches the server. It:

1. Deploys the current `main`.
2. Deploys your change over it, then checks that the site loads and data is kept.
3. Deploys again with nothing new and checks that nothing restarts.
4. Deploys a broken migration and checks that the database is restored.
5. Deploys a fix and checks that it recovers.

It starts with an empty database, so it can't catch a migration that fails only on
production's data. It also doesn't use the server's own settings or certificate.

## Other Workflows

These run outside your pull request:

| Workflow | When | Does |
|---|---|---|
| Documentation | Pull requests that change `docs/` or the README | Builds the docs site |
| Playwright | Weekly, or on demand | Real-browser tests; keeps failure traces for 14 days |
| CI History Report | Mondays, or on demand | Summarizes the past week's check times and failures |
| Deploy Production | Merges into `main` | Deploys and verifies production |
| Dependabot | Weekly | Opens dependency update pull requests into `develop` |

## Push a Trivial Fix Directly

Repository admins can push straight to `develop`, skipping the pull request, for
spacing or formatting fixes only.

:::caution[No checks run on a direct push]
Releases into `main` skip lint and tests, so anything pushed directly to
`develop` reaches production unchecked. Use a pull request for anything beyond
whitespace or comments.
:::

1. Switch to an up-to-date `develop`:

   ```bash
   git checkout develop
   git pull --ff-only origin develop
   ```

2. Make the edit, then lint and review it:

   ```bash
   npm run lint
   git diff
   ```

3. Commit only that file and push:

   ```bash
   git add path/to/file
   git commit -m "Short description of the fix"
   git push origin develop
   ```

   GitHub accepts the push with a "Bypassed rule violations" notice. If it is
   rejected because someone else pushed first, run
   `git pull --rebase origin develop`, lint again, and push.

## Change CI

The workflows live in `.github/workflows/`, and the scripts they call in
`scripts/ci/`. When you change them:

1. Keep the required check names; the branch rules depend on them.
2. Run `bash -n` and `shellcheck` on any changed shell script.
3. Watch the first run on GitHub. Triggers, permissions, and caches can only be
   tested there.
4. Update the tables in this guide.
