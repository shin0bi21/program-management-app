import {
  useCycleReferences,
  useProgramReferences,
  useSchoolReferences,
} from '../../../../common/features/referenceData/hooks/useReferenceData';

/**
 * Supplies the reference queries used by Youth filters and forms.
 * Program access scoping is enforced by the backend policy.
 * @example const { programData, schoolData } = useYouthReferenceData()
 */
export default function useYouthReferenceData() {
  const programData = useProgramReferences({ assignedOnly: true });
  const cycleData = useCycleReferences();
  const schoolData = useSchoolReferences();

  return { programData, cycleData, schoolData };
}
