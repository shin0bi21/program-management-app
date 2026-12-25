// Reference-value outline and shared ESLint constants for the backend reference scaffold.
export const REFERENCE_OPTIONS_NAME = /^[A-Z][A-Z0-9_]*_OPTIONS$/;
export const REFERENCE_LABEL_HELPER = 'referenceLabel';
export const REFERENCE_LABEL_ALIAS = /\bAS\s+[a-z][a-z0-9_]*_label\b/i;
export const REFERENCE_SCAFFOLD_COMMAND = 'npm run scaffold:backend -- reference <domain> <field>';

/**
 * Returns the options, contract, row-label, and service outline for one reference value.
 * @param domain - Feature domain in camelCase, such as task.
 * @param field - Row field in camelCase, such as priority.
 * @example renderReference('task', 'priority') // TASK_PRIORITY_OPTIONS labeled as priority_label
 */
export function renderReference(domain: string, field: string): string {
  const Domain = domain[0].toUpperCase() + domain.slice(1);
  const Field = field[0].toUpperCase() + field.slice(1);
  const options = `${snake(domain)}_${snake(field)}_OPTIONS`.toUpperCase();
  const plural = pluralize(field);

  return `// common/contracts/${domain}.schemas.ts: the value's one options list, IDs, served options, and row label.
export const ${options} = [
  { id: 'first_value', name: 'First Value' },
  { id: 'second_value', name: 'Second Value' },
] satisfies ${Domain}ReferenceData['${plural}'];

export const ${domain}${Field}Schema = z.enum(['first_value', 'second_value']);
// In the row schema; make both nullable when the value can be absent.
  ${field}: ${domain}${Field}Schema,
  ${field}Label: z.string(),
// In the reference-data response.
  ${plural}: z.array(optionSchema(${domain}${Field}Schema)),

// common/services/${domain}.service.ts: label the stored column inside SQL so rows and search share it.
const ${field}Label = ${REFERENCE_LABEL_HELPER}(${options}, sql\`${domain}.${snake(field)}\`);
// A derived value labels its SQL fragment instead:
//   const ${domain}${Field} = sql\`CASE WHEN ... THEN 'first_value' ELSE 'second_value' END\`;
//   const ${field}Label = ${REFERENCE_LABEL_HELPER}(${options}, ${domain}${Field});
// In the row projection, beside the value:
      ${domain}.${snake(field)},
      \${${field}Label} AS ${snake(field)}_label,
// In the search text, when people search by the displayed label:
  \${${field}Label}

// common/services/${domain}.service.ts: serve the options with the feature's reference data.
return { ...referenceData, ${plural}: ${options} };
`;
}

/** Returns a simple plural form for a camelCase reference field name. @example pluralize('category') // 'categories' */
function pluralize(value: string): string {
  if (value.endsWith('s')) return `${value}es`;
  if (value.endsWith('y')) return `${value.slice(0, -1)}ies`;
  return `${value}s`;
}

/** Converts camelCase to snake_case. @example snake('dueDate') // 'due_date' */
function snake(value: string): string {
  return value.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
}
