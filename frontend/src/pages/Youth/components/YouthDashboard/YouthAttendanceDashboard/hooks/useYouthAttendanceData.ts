import { useQuery } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../../../http/errors';
import { getAttendance } from '../../../../../../common/features/Attendance/api/attendance.api';

/**
 * Loads grouped attendance for the selected youth.
 * @param queryKey - Youth query prefix; attendance reads use `[...queryKey, 'attendance', youthId]`.
 * @param youthId - Selected youth ID; null leaves the dashboard without a selection.
 * @returns Complete cycle attendance, request state, and the dashboard's retry action.
 * @example useYouthAttendanceData(YOUTH_QUERY_KEY, selectedProfileId) // one read shared with the attendance editor
 */
export default function useYouthAttendanceData(queryKey: readonly unknown[], youthId: string | null) {
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [...queryKey, 'attendance', youthId],
    queryFn: ({ signal }) => getAttendance({ youthIds: [youthId!] }, { signal }),
    enabled: Boolean(youthId),
  });

  return {
    attendance: data ?? null,
    loading: isLoading,
    error: error ? getErrorMessage(error, 'Could not load attendance.') : null,
    retry: refetch,
  };
}
