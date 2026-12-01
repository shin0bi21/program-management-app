import { useQuery } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../../../http/errors';
import { getAttendance } from '../../../../../../common/features/Attendance/api/attendance.api';

/**
 * Loads grouped attendance for the selected youth.
 * @param youthId - Selected youth ID; null leaves the dashboard without a selection.
 * @returns Complete cycle attendance, request state, and the dashboard's retry action.
 * @example useYouthAttendanceData(selectedProfileId) // one read shared with the attendance editor
 */
export default function useYouthAttendanceData(youthId: string | null) {
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['youth', 'attendance', youthId],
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
