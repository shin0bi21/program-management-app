// Single entrypoint exporting the local ESLint plugin and shared file-scope constants.
import { backendReferenceValues } from './backend/contracts/referenceValues.ts';
import { backendRequireEnv } from './backend/requireEnv.ts';
import { deleteReturnsNoContent } from './backend/routes/deleteReturnsNoContent.ts';
import { backendRouteGuards } from './backend/routes/routeGuards.ts';
import { lockBeforeWrite } from './backend/services/lockBeforeWrite.ts';
import { backendFeatureStructure } from './backend/structure.ts';
import { frontendApiAdapters } from './frontend/api/apiAdapters.ts';
import { formModalHook } from './frontend/modals/formModalHook.ts';
import { formModalRecord } from './frontend/modals/formModalRecord.ts';
import { formModalView } from './frontend/modals/formModalView.ts';
import { modalOpening } from './frontend/modals/modalOpening.ts';
import { referenceLabels } from './frontend/referenceData/referenceLabels.ts';
import { frontendStructure } from './frontend/structure.ts';
import { cursorSortKeys } from './shared/cursorSortKeys.ts';
import { importDirection } from './shared/importDirection.ts';
import { testFileOrder } from './shared/testFileOrder.ts';

export { CONTRACT_FILES, PAGES } from './helpers.ts';

export const localPlugin = {
  rules: {
    'import-direction': importDirection,
    'form-modal-hook': formModalHook,
    'form-modal-view': formModalView,
    'form-modal-record': formModalRecord,
    'modal-opening': modalOpening,
    'cursor-sort-keys': cursorSortKeys,
    'reference-labels': referenceLabels,
    'backend-feature-structure': backendFeatureStructure,
    'backend-reference-values': backendReferenceValues,
    'backend-require-env': backendRequireEnv,
    'backend-route-guards': backendRouteGuards,
    'frontend-api-adapters': frontendApiAdapters,
    'frontend-structure': frontendStructure,
    'lock-before-write': lockBeforeWrite,
    'delete-returns-no-content': deleteReturnsNoContent,
    'test-file-order': testFileOrder,
  },
};
