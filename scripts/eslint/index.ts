// Single entrypoint exporting the local ESLint plugin and shared file-scope constants.
import { backendFeatureStructure } from './backend/backendFeatureStructure.ts';
import { backendReferenceValues } from './backend/referenceValues.ts';
import { deleteReturnsNoContent } from './backend/routes/deleteReturnsNoContent.ts';
import { lockBeforeWrite } from './backend/services/lockBeforeWrite.ts';
import { frontendStructure } from './frontend/frontendStructure.ts';
import { formModalHook } from './frontend/modals/formModalHook.ts';
import { formModalRecord } from './frontend/modals/formModalRecord.ts';
import { formModalView } from './frontend/modals/formModalView.ts';
import { modalOpening } from './frontend/modals/modalOpening.ts';
import { referenceLabels } from './frontend/referenceLabels.ts';
import { cursorSortKeys } from './shared/cursorSortKeys.ts';
import { importDirection } from './shared/importDirection.ts';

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
    'frontend-structure': frontendStructure,
    'lock-before-write': lockBeforeWrite,
    'delete-returns-no-content': deleteReturnsNoContent,
  },
};
