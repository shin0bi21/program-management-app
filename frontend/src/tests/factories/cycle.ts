import type { CycleReference } from '../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';

/**
 * Builds a complete active cycle.
 * @param overrides - Cycle fields supplied by the test scenario.
 * @example makeCycle({ status: 'completed' }) // a completed Summer 2026 cycle
 */
export function makeCycle(overrides: Partial<CycleReference> = {}): CycleReference {
  return {
    id: 'cycle-1',
    title: 'Summer 2026',
    startsOn: '2026-07-01',
    endsOn: '2026-09-01',
    status: 'active',
    ...overrides,
  };
}
