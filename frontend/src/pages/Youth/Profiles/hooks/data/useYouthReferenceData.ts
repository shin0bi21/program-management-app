import {
  useCycleReferences,
  useProgramReferences,
  useSchoolReferences,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';

/**
 * Supplies the reference queries used by Youth filters. Staff see every youth, so they can filter by every program.
 * @example const { programData, schoolData } = useYouthReferenceData()
 */
export default function useYouthReferenceData() {
  const programData = useProgramReferences();
  const cycleData = useCycleReferences();
  const schoolData = useSchoolReferences();

  return { programData, cycleData, schoolData };
}
