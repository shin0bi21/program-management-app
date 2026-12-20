import eslint from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import { dirname, relative, resolve, sep } from 'node:path';
import tseslint from 'typescript-eslint';
import { BACKEND_FEATURE_ROOT, featureLayoutViolation } from './scripts/scaffold/backend/layout.ts';

const PAGES = 'frontend/src/pages/';
const COMMON_FEATURES = 'frontend/src/common/features/';
const COMMON_COMPONENTS = 'frontend/src/common/components/';
const PAGE_FAMILY_COMMON = /^frontend\/src\/pages\/[^/]+\/common(?:\/|$)/;
const CONTRACT_FILES = ['backend/src/common/contracts/**/*.ts', 'backend/src/features/*/**/contracts/**/*.ts'];
const CONTRACT_PATH = /^backend\/src\/(?:common\/contracts\/|features\/(?:[^/]+\/)+contracts\/)/;
const LEGACY_BACKEND_FEATURES = [
  'auth', 'homepage', 'outreach/leads', 'programming/programs', 'programming/sessions',
  'referenceData', 'settings/accounts', 'settings/preferences', 'staff/tasks', 'youth',
];
const FETCH_MESSAGE = 'Frontend requests must use the centralized API client.';
const FORM_MODAL_HOOK_FILE = /\/hooks\/use[A-Z]\w*Modal\.tsx?$/;
const FORM_MODAL_VIEW_FILE = /\/([A-Z]\w*Modal)\.tsx$/;
const MODAL_COMPONENT_IMPORT = /\/(?:[A-Z]\w*)?Modal(?:\.tsx)?$/;
const CALLER_MODAL_PROPS = new Set(['id', 'isOpen', 'onClose', 'save', 'formId', 'footer', 'action', 'statusMessages']);
const SORT_KEY_SCHEMA = /^[a-z]\w*SortKeySchema$/;
const SORT_KEY_MESSAGE = 'Cursor-list sort keys come from the contract: pass <domain>SortKeySchema.options.';
const REFERENCE_LABEL_MESSAGE = 'Reference value labels come from the backend: render the row\'s <field>Label or the options served with the feature\'s reference data (docs/backend/reference-data.md).';
const BANNED_FORM_MODAL_HOOK_KEY = /^(?:setValue|getValues|onValid|isFormLocked|isOpen|save|statusMessages|error|(?:toggle|update|change|on)[A-Z]\w*)$/;

/**
 * Reports imports that run against pages → common/features → common/components,
 * reach the backend other than through its contracts, or leave the contracts.
 */
const importDirection = {
  meta: {
    type: 'problem',
    docs: { description: 'Enforce the frontend and contract ownership import direction.' },
    schema: [],
  },
  create(context) {
    const importer = repositoryPath(context.filename);
    const check = node => {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string') return;

      const target = specifier.startsWith('.') ? repositoryPath(resolve(dirname(context.filename), specifier)) : specifier;
      const message = importDirectionViolation(importer, target);
      if (message) context.report({ node: node.source, message: `${message} (${specifier}).` });
    };

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
    };
  },
};

/**
 * Converts an absolute path to a repository-relative POSIX path.
 * @example repositoryPath(`${import.meta.dirname}/frontend/src/app/App.tsx`) // 'frontend/src/app/App.tsx'
 */
function repositoryPath(absolutePath) {
  return relative(import.meta.dirname, absolutePath).split(sep).join('/');
}

/** Reports feature files that are outside their capability or layer folder. */
const backendFeatureLayout = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep backend routes, contracts, policies, and services in their capability folders.' },
    schema: [],
  },
  create(context) {
    const message = featureLayoutViolation(repositoryPath(context.filename));
    return message ? { Program: node => context.report({ node, message }) } : {};
  },
};

/**
 * Names the ownership rule an import breaks, or returns undefined when the direction is allowed.
 * @example importDirectionViolation('frontend/src/common/features/a.ts', 'frontend/src/pages/Leads/Leads.tsx') // 'Common features cannot import pages'
 */
function importDirectionViolation(importer, target) {
  if (CONTRACT_PATH.test(importer)) {
    const allowed = target === 'zod' || CONTRACT_PATH.test(target)
      || (importer.endsWith('.test.ts') && target === 'vitest');
    return allowed ? undefined : 'Contracts can import only zod and other contracts';
  }

  if (target.startsWith('backend/') && !CONTRACT_PATH.test(target)) {
    return 'The frontend can import the backend only through feature or shared contracts';
  }

  if (importer.startsWith(COMMON_COMPONENTS)) {
    return target.startsWith(PAGES) || target.startsWith(COMMON_FEATURES)
      ? 'Common components cannot import features or pages'
      : undefined;
  }

  if (importer.startsWith(COMMON_FEATURES)) {
    return target.startsWith(PAGES) ? 'Common features cannot import pages' : undefined;
  }

  if (PAGE_FAMILY_COMMON.test(importer) && target.startsWith(PAGES) && !PAGE_FAMILY_COMMON.test(target)) {
    return "Page-family common code cannot import a route page's private code";
  }

  return undefined;
}

/** Reports keys a form modal hook (a modal hook that calls useForm) returns outside the scaffolded shape. */
const formModalHook = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep form modal hook return keys in the scaffolded shape.' },
    schema: [],
  },
  create(context) {
    if (!FORM_MODAL_HOOK_FILE.test(repositoryPath(context.filename))) return {};

    let callsUseForm = false;
    const returnedKeys = [];
    return {
      'ImportDeclaration[source.value="@tanstack/react-query"] > ImportSpecifier[imported.name="useMutation"]': node => {
        context.report({ node, message: 'Modal handles submission. Expose validated form input from this hook.' });
      },
      'CallExpression[callee.name="useForm"]': () => { callsUseForm = true; },
      'ExportDefaultDeclaration > FunctionDeclaration > BlockStatement > ReturnStatement > ObjectExpression > Property[key.type="Identifier"]':
        property => returnedKeys.push(property.key),
      'Program:exit': () => {
        if (!callsUseForm) return;
        returnedKeys.filter(key => BANNED_FORM_MODAL_HOOK_KEY.test(key.name)).forEach(key => context.report({
          node: key,
          message: `Form modal hooks do not return ${key.name}; expose field selectors and a validated submit handler.`,
        }));
      },
    };
  },
};

/** Enforces on-demand opening at call sites and the shared Modal's lifecycle boundary. */
const modalOpening = {
  meta: {
    type: 'problem',
    docs: { description: 'Open dialog instances through useOpenModal and give the shared Modal its content and submit action.' },
    schema: [],
  },
  create(context) {
    const imports = new Map();
    const openingElements = [];
    const filename = repositoryPath(context.filename);

    return {
      ImportDeclaration(node) {
        const source = node.source.value;
        const defaultImport = node.specifiers.find(specifier => specifier.type === 'ImportDefaultSpecifier');
        if (node.importKind !== 'type' && defaultImport && MODAL_COMPONENT_IMPORT.test(source)) {
          imports.set(defaultImport.local.name, source);
        }
      },
      JSXOpeningElement(node) {
        if (node.name.type === 'JSXIdentifier') openingElements.push(node);
      },
      'Program:exit'() {
        for (const element of openingElements) {
          const source = imports.get(element.name.name);
          if (!source) continue;
          if (filename === 'frontend/src/auth/reauth/ReAuthProvider.tsx' && /\/ReLoginModal(?:\.tsx)?$/.test(source)) continue;

          const isDefinition = context.sourceCode.getAncestors(element).some(ancestor =>
            ancestor.type === 'FunctionDeclaration' && /Modal$/.test(ancestor.id?.name ?? ''),
          );
          if (!isDefinition) {
            context.report({ node: element.name, message: 'Open the modal with useOpenModal() and supply the opening data in the action.' });
          }

          if (!/\/Modal(?:\.tsx)?$/.test(source)) continue;
          for (const attribute of element.attributes) {
            if (attribute.type === 'JSXAttribute' && CALLER_MODAL_PROPS.has(attribute.name.name)) {
              context.report({ node: attribute.name, message: 'The shared Modal owns opening, closing, and submission state.' });
            }
          }
        }
      },
    };
  },
};

/** Reports a form modal view (a <Name>Modal.tsx that renders a form) that does not bind its hook as const form = use<Name>(props). */
const formModalView = {
  meta: {
    type: 'problem',
    docs: { description: 'Bind a form modal view to its hook as const form = use<Name>(props).' },
    schema: [],
  },
  create(context) {
    const viewName = FORM_MODAL_VIEW_FILE.exec(repositoryPath(context.filename))?.[1];
    if (!viewName) return {};

    const hookName = `use${viewName}`;
    let rendersForm = false;
    const problems = [];
    return {
      'JSXOpeningElement[name.name="form"]': () => { rendersForm = true; },
      [`CallExpression[callee.name="${hookName}"]`]: call => {
        const binding = call.parent;
        const bindsForm = binding.type === 'VariableDeclarator' && binding.id.type === 'Identifier' && binding.id.name === 'form';
        const [argument, ...extraArguments] = call.arguments;
        const passesProps = !extraArguments.length && (
          (argument?.type === 'Identifier' && argument.name === 'props')
          || (argument?.type === 'MemberExpression' && argument.object.name === 'props' && argument.property.name === 'data')
        );
        if (!bindsForm || !passesProps) {
          problems.push({ node: call, message: `Bind the hook as const form = ${hookName}(props) or pass props.data to a modal body hook.` });
        }
      },
      'VariableDeclarator[id.type="ObjectPattern"][init.name="form"]': declarator => {
        problems.push({ node: declarator, message: 'Read form state as form.x instead of destructuring form.' });
      },
      'Program:exit': () => {
        if (rendersForm) problems.forEach(problem => context.report(problem));
      },
    };
  },
};

/** Keeps a mode-only add/edit union inside the opening owner. */
const formModalRecord = {
  meta: {
    type: 'problem',
    docs: { description: 'Pass the saved record directly to simple add/edit forms.' },
    schema: [],
  },
  create(context) {
    const filename = repositoryPath(context.filename);
    const selectors = [
      'ExportNamedDeclaration > TSTypeAliasDeclaration[id.name=/(?:Modal|Form)Target$/] > TSUnionType[types.length=2]',
    ];
    if (FORM_MODAL_HOOK_FILE.test(filename) || FORM_MODAL_VIEW_FILE.test(filename)) {
      selectors.push('TSPropertySignature[key.name="target"] > TSTypeAnnotation > TSUnionType[types.length=2]');
    }

    return {
      [selectors.join(', ')]: node => {
        const add = node.types.find(type => modalTargetMode(type) === 'add');
        const edit = node.types.find(type => modalTargetMode(type) === 'edit');
        if (add?.members.length === 1 && edit?.members.length === 2) {
          context.report({
            node,
            message: 'Keep this add/edit target private to the opening owner. Pass the optional saved record to the modal form.',
          });
        }
      },
    };
  },
};

/**
 * Reads the discriminant of an inline modal target branch.
 * @example modalTargetMode(branch) // 'edit' for { mode: 'edit'; program: Program }
 */
function modalTargetMode(branch) {
  if (branch.type !== 'TSTypeLiteral') return undefined;
  const mode = branch.members.find(member => member.type === 'TSPropertySignature' && member.key.name === 'mode');
  const annotation = mode?.typeAnnotation?.typeAnnotation;
  return annotation?.type === 'TSLiteralType' ? annotation.literal.value : undefined;
}

/**
 * Reports cursor-list sort keys not taken from the contract's <domain>SortKeySchema, so the route,
 * table preferences, sortable columns, and request types share one key list.
 */
const cursorSortKeys = {
  meta: {
    type: 'problem',
    docs: { description: 'Take cursor-list sort keys from the contract <domain>SortKeySchema.' },
    schema: [],
  },
  create(context) {
    const isSortKeyOptions = node => node?.type === 'MemberExpression'
      && node.property.name === 'options'
      && SORT_KEY_SCHEMA.test(node.object.name ?? '');
    const check = (node, reportNode = node) => {
      if (!isSortKeyOptions(node)) context.report({ node: reportNode, message: SORT_KEY_MESSAGE });
    };
    const reportUntypedSort = reference => context.report({
      node: reference,
      message: `Type cursor-list sorting with the contract key: ${reference.typeName.name}<<Domain>SortKey>.`,
    });

    return {
      'CallExpression[callee.name="cursorListFields"]': call => check(call.arguments[0], call),
      'CallExpression[callee.name="useTablePreferences"] > ObjectExpression > Property[key.name="tableKeys"]':
        property => check(property.value),
      'JSXAttribute[name.name="sortableColumns"]': attribute => check(attribute.value?.expression, attribute),
      'TSTypeReference[typeName.name="CursorRequest"]:not([typeArguments])': reportUntypedSort,
      'TSTypeReference[typeName.name="ListSort"]:not([typeArguments])': reportUntypedSort,
    };
  },
};

/**
 * Reports frontend label maps and filter options with literal labels, so each reference value's
 * label has one backend source: a row label field or the options served in reference data.
 */
const referenceLabels = {
  meta: {
    type: 'problem',
    docs: { description: 'Take reference value labels from the backend instead of frontend maps.' },
    schema: [],
  },
  create(context) {
    const report = node => context.report({ node, message: REFERENCE_LABEL_MESSAGE });

    return {
      'VariableDeclarator[id.name=/labels$/i]': declarator => report(declarator.id),
      'Property[key.name="options"] > ArrayExpression > ObjectExpression > Property[key.name="label"][value.type="Literal"]':
        label => report(label),
    };
  },
};

/** Every linted file: ignores, recommended presets, the local plugin, and naming rules. */
const sharedConfig = [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'frontend/coverage/**',
      'backend/coverage/**',
      'backend/src/common/types/database.ts',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      local: {
        rules: {
          'import-direction': importDirection,
          'form-modal-hook': formModalHook,
          'form-modal-view': formModalView,
          'form-modal-record': formModalRecord,
          'modal-opening': modalOpening,
          'cursor-sort-keys': cursorSortKeys,
          'reference-labels': referenceLabels,
          'backend-feature-layout': backendFeatureLayout,
        },
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'variable',
          modifiers: ['destructured'],
          format: null,
        },
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'function',
          format: ['camelCase', 'PascalCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'parameter',
          modifiers: ['destructured'],
          format: null,
        },
        {
          selector: 'parameter',
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'typeLike',
          format: ['PascalCase'],
        },
      ],
    },
  },
];

/** Frontend app, Vite, and Playwright: browser globals, React hooks, form modals, and the API client. */
const frontendConfig = [
  {
    files: [
      'frontend/src/**/*.{ts,tsx}',
      'frontend/vite.config.ts',
      'frontend/playwright.config.ts',
      'frontend/playwright/**/*.{ts,tsx}',
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    rules: {
      'local/form-modal-hook': 'error',
      'local/form-modal-view': 'error',
      'local/form-modal-record': 'error',
    },
  },
  {
    files: ['frontend/src/**/*.tsx'],
    ignores: ['**/*.{test,spec,story}.tsx'],
    rules: { 'local/modal-opening': 'error' },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: ['frontend/src/http/transport.ts', '**/*.{test,spec}.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: FETCH_MESSAGE }],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis'].map(object => ({ object, property: 'fetch', message: FETCH_MESSAGE })),
      ],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: [
      '**/*.{test,spec,story}.{ts,tsx}',
      // Labels that move to the backend in #2020.
      'frontend/src/pages/Settings/Users/types.ts',
      'frontend/src/pages/Settings/Users/hooks/preferences/useUserPreferences.ts',
      'frontend/src/pages/Youth/types.ts',
      'frontend/src/pages/Programming/Sessions/components/SessionNotes/utils/sessionNoteCategories.ts',
    ],
    rules: {
      'local/reference-labels': 'error',
    },
  },
];

/** Code on both sides of the contracts: import direction and contract-owned cursor sort keys. */
const contractsBoundaryConfig = [
  {
    files: ['frontend/src/**/*.{ts,tsx}', ...CONTRACT_FILES],
    rules: {
      'local/import-direction': 'error',
    },
  },
  {
    files: [`${PAGES}**/*.{ts,tsx}`, ...CONTRACT_FILES],
    rules: {
      'local/cursor-sort-keys': 'error',
    },
  },
];

/** Backend runtime, scripts, and integrations: Node globals, feature layout, and audited transactions. */
const backendConfig = [
  {
    files: [
      'backend/src/**/*.ts',
      'backend/db/scripts/**/*.ts',
      'backend/integrations/**/*.ts',
      'backend/vitest.config.mts',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: [`${BACKEND_FEATURE_ROOT}/**/*.ts`],
    ignores: [
      `${BACKEND_FEATURE_ROOT}/staff/staffChecks.ts`,
      ...LEGACY_BACKEND_FEATURES.flatMap(feature => [
        `${BACKEND_FEATURE_ROOT}/${feature}/*.permissions.ts`,
        `${BACKEND_FEATURE_ROOT}/${feature}/{contracts,policies,routes,services}/**/*.ts`,
      ]),
    ],
    rules: { 'local/backend-feature-layout': 'error' },
  },
  {
    files: ['backend/src/**/*.ts'],
    ignores: [
      'backend/src/common/services/dataService.ts',
      'backend/src/common/test/**',
      '**/*.{test,spec}.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.object.name='sql'][callee.property.name='begin']",
          message: 'Open transactions with transaction() from common/services/dataService so the write is tagged for the audit.',
        },
        {
          selector: 'CallExpression[callee.object.name=/_OPTIONS$/]',
          message: 'Label reference values inside SQL with referenceLabel() from common/services/referenceOptions instead of looking them up in TypeScript.',
        },
      ],
    },
  },
];

/** Repository tooling scripts. */
const scriptsConfig = [
  {
    files: ['scripts/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
];

/** Test files on either side; listed last so its no-restricted-syntax replaces any earlier one. */
const testConfig = [
  {
    files: [
      '**/*.{test,spec}.{js,jsx,ts,tsx}',
      'frontend/playwright/**/*.{js,jsx,ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='only']",
          message: 'Focused test markers must not be committed.',
        },
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='skip']",
          message: 'Skipped test markers must not be committed.',
        },
        ...['fdescribe', 'fit'].map(name => ({
          selector: `CallExpression[callee.type='Identifier'][callee.name='${name}']`,
          message: 'Focused test markers must not be committed.',
        })),
        ...['xdescribe', 'xit', 'xtest'].map(name => ({
          selector: `CallExpression[callee.type='Identifier'][callee.name='${name}']`,
          message: 'Skipped test markers must not be committed.',
        })),
      ],
    },
  },
];

export default tseslint.config(
  ...sharedConfig,
  ...frontendConfig,
  ...contractsBoundaryConfig,
  ...backendConfig,
  ...scriptsConfig,
  ...testConfig,
);
