import type { SchoolReference } from '../../../../../backend/src/contracts/referenceData/referenceData.schemas';

export type School = SchoolReference;

export type SchoolAction =
  | { type: 'add' }
  | { type: 'edit'; school: School }
  | { type: 'delete'; school: School };

export interface SchoolSelection {
  schoolId: string;
  onChange: (schoolId: string) => void;
}
