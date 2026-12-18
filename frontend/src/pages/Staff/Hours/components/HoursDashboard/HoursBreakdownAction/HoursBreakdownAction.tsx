import { useEffect, useState } from 'react';

import Button from '../../../../../../common/components/Button/Button';
import Modal from '../../../../../../common/components/Modal/Modal';
import type { HoursPayPeriod } from '../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import '../../../utils/hoursCategoryColors.css';
import './HoursBreakdownAction.css';

interface HoursBreakdownData {
  total: number;
  title: string;
  subtitle: string;
  breakdown: HoursPayPeriod['breakdown'];
}

type HoursBreakdownActionProps = {
  data: HoursBreakdownData | null;
  scopeKey: string;
};

/**
 * Opens a staff summary's category breakdown and closes it when its selection or availability changes.
 * @param props.data - The current summary's decimal hours and breakdown; null disables the action.
 * @param props.scopeKey - Staff and period/cycle identity, used to discard a departing breakdown.
 * @example <HoursBreakdownAction data={summary} scopeKey="staff-1:cycle-1" />
 */
export default function HoursBreakdownAction({ data, scopeKey }: HoursBreakdownActionProps) {
  const [openScope, setOpenScope] = useState<string | null>(null);
  const hasData = data !== null;

  useEffect(() => setOpenScope(null), [scopeKey, hasData]);

  return <>
    <Button
      size="sm"
      variant="secondary"
      aria-haspopup="dialog"
      disabled={!hasData}
      onClick={() => setOpenScope(scopeKey)}
    >
      See Breakdown
    </Button>
    <Modal
      isOpen={openScope === scopeKey && hasData}
      onClose={() => setOpenScope(null)}
      title={data?.title ?? ''}
      maxWidth="440px"
    >
      {data && <>
        <p className="hours-breakdown__modal-subtitle">{data.subtitle}</p>
        {data.breakdown.length ? <>
          <div className="hours-breakdown__segments" role="img" aria-label={`Breakdown of ${data.total.toFixed(2)} hours`}>
            {data.breakdown.map(({ category, hours }) => <span
              key={category}
              className={`hours-breakdown__segment hours-category--${category}`}
              style={{ width: `${data.total > 0 ? (hours / data.total) * 100 : 0}%` }}
              aria-hidden="true"
            />)}
          </div>
          <dl className="hours-breakdown__breakdown">
            {data.breakdown.map(({ category, categoryLabel, hours }) => <div
              key={category}
              className={`hours-breakdown__breakdown-row hours-category--${category}`}
            >
              <dt>{categoryLabel}</dt>
              <dd>{hours.toFixed(2)}</dd>
            </div>)}
          </dl>
        </> : <p className="hours-breakdown__no-breakdown">No hours recorded.</p>}
        <div className="hours-breakdown__total"><span className="hours-breakdown__total-label">Total</span><span>{data.total.toFixed(2)}</span></div>
      </>}
    </Modal>
  </>;
}
