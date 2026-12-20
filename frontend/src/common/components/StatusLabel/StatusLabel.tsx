import Label, { type LabelTone } from '../Label/Label';

const STATUS_TONES = {
  upcoming: 'info',
  active: 'success',
  in_progress: 'warning',
  inactive: 'muted',
  open: 'muted',
  closed: 'success',
  overdue: 'danger',
  completed: 'success',
  cancelled: 'muted',
} as const satisfies Record<string, LabelTone>;

interface StatusLabelProps {
  status: keyof typeof STATUS_TONES;
  label: string;
}

/**
 * Displays a lifecycle status badge using the shared status-to-tone mapping.
 * @param props.status - Task, session, or program status that selects the badge's visual meaning.
 * @example <StatusLabel status="in_progress" label="In Progress" /> uses the warning palette.
 */
export default function StatusLabel({ status, label }: StatusLabelProps) {
  return <Label tone={STATUS_TONES[status]} className="status-label">{label}</Label>;
}
