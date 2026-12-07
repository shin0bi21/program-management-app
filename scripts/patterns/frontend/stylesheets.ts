import { addMatches, type Findings } from '../utils.ts';

const RULES: Array<[RegExp, string]> = [
  [/\{[^{}\n]*:[^{}\n]*\}/g, 'Write each rule block across lines, one declaration per line.'],
  [/;[ \t]*[\w-]+[ \t]*:/g, 'Write one declaration per line.'],
  [/(?<![\w.\d])\.\d/g, 'Write fractional numbers with a leading zero (0.75rem).'],
  [/\}\n[ \t]*[^\s}]/g, 'Separate rule blocks with a blank line.'],
];

/**
 * Appends formatting findings for frontend stylesheets; comments are ignored but keep their line numbers.
 * @example checkStylesheetFormat([], 'frontend/src/a.css', '.a { color: red; }') // one finding
 */
export function checkStylesheetFormat(violations: Findings, file: string, source: string): void {
  if (!/^frontend\/src\/.*\.css$/.test(file)) return;
  const code = source.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '));
  for (const [pattern, message] of RULES) addMatches(violations, file, code, pattern, message);
}
