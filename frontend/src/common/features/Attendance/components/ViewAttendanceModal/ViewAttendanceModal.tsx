import ViewFileModal from '../../../ViewFileModal/ViewFileModal';
import { getAttendanceReportPdf } from '../../api/attendance.api';
import type { AttendanceReport } from '../../../../../../../backend/src/common/contracts/attendance.schemas';

/** Supplies the file viewer with the attendance report for one group. */
export default function ViewAttendanceModal({ attendance }: { attendance: AttendanceReport }) {
  const { programCycle } = attendance;
  const filename = `${programCycle.program} - ${programCycle.cycle} Attendance Report.pdf`
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  return <ViewFileModal
    maxWidth="1100px"
    title={`${programCycle.cycle} Attendance Report`}
    mimeType="application/pdf"
    downloadName={filename}
    downloadLabel="Download PDF"
    loadFile={signal => getAttendanceReportPdf(attendance, { signal })}
    formatLoadError={() => 'Could not load attendance report.'}
  />;
}
