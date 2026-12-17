import type { SchoolReference } from '../../../../../backend/src/contracts/referenceData/referenceData.schemas';

export type SchoolAction =
  | { type: 'add' }
  | { type: 'edit'; school: SchoolReference }
  | { type: 'delete'; school: SchoolReference };

export interface SchoolSelection {
  schoolId: string;
  onChange: (schoolId: string) => void;
}
