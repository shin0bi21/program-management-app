// @vitest-environment node
// Scope: verifies every Hours category defines the shared color variables used by labels and breakdowns.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { programCategorySchema } from '../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

// Vitest does not process CSS, so read the stylesheet source directly.
const colorsCss = readFileSync(join(__dirname, 'hoursCategoryColors.css'), 'utf8');

const rules = [...colorsCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({
  selectors: selectors.split(',').map(selector => selector.trim()),
  body,
}));

it.each(programCategorySchema.options)('defines shared colors for the %s category', category => {
  const rule = rules.find(({ selectors }) => selectors.includes(`.hours-category.${category}`));

  expect(rule?.body).toContain('--hours-category-color:');
  expect(rule?.body).toContain('--hours-category-bg:');
});
