// Shared Git helpers for repository analysis and pattern-check scripts.

import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

/**
 * Runs Git in the supplied repository root and returns raw UTF-8 stdout; failures throw.
 * @example gitRaw('/repo', ['status', '--porcelain=v1', '-z'])
 */
export function gitRaw(repoRoot: string, args: string[], maxBuffer = 64 * 1024 * 1024): string {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Runs Git in the supplied repository root and returns trimmed stdout; failures throw.
 * @example gitText('/repo', ['branch', '--show-current'])
 */
export function gitText(repoRoot: string, args: string[]): string {
  return gitRaw(repoRoot, args).trim();
}

/**
 * Resolves the comparison base: environment override, origin/develop, remote HEAD, or HEAD.
 * @example resolveDefaultBase('/repo', 'CHECK_PATTERNS_BASE_REF') // 'origin/develop'
 */
export function resolveDefaultBase(repoRoot: string, envVarName: string): string {
  const override = process.env[envVarName];
  if (override) return override;

  try {
    gitText(repoRoot, ['rev-parse', '--verify', '--quiet', 'origin/develop^{commit}']);
    return 'origin/develop';
  } catch {
    // A local-only checkout may not have a remote develop reference.
  }

  try {
    return gitText(repoRoot, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']) || 'HEAD';
  } catch {
    return 'HEAD';
  }
}

/**
 * Verifies baseRef resolves to a commit and returns its merge-base with HEAD; invalid bases throw.
 * @example resolveMergeBase('/repo', 'origin/develop') // 40-char commit SHA
 */
export function resolveMergeBase(repoRoot: string, baseRef: string): string {
  try {
    gitText(repoRoot, ['rev-parse', '--verify', '--quiet', `${baseRef}^{commit}`]);
    return gitText(repoRoot, ['merge-base', baseRef, 'HEAD']);
  } catch {
    throw new Error(`Base revision '${baseRef}' does not exist.`);
  }
}

/**
 * Lists existing tracked and nonignored untracked regular files in one NUL-delimited Git call.
 * @example listRepositoryFiles('/repo') // repository-relative POSIX paths
 */
export function listRepositoryFiles(repoRoot: string): string[] {
  const output = gitRaw(repoRoot, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']);
  const seen = new Set<string>();
  const files: string[] = [];

  for (const file of output.split('\0')) {
    if (!file || seen.has(file)) continue;
    seen.add(file);
    const absolute = resolve(repoRoot, file);
    if (existsSync(absolute) && statSync(absolute).isFile()) {
      files.push(file);
    }
  }

  return files;
}
