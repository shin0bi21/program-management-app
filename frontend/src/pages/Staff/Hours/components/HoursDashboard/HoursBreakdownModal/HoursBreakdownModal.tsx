import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import type { HoursPayPeriod } from '../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';
import '../../../utils/hoursCategoryColors.css';
import './HoursBreakdownModal.css';

interface HoursBreakdownData {
  total: number;
  title: string;
  subtitle: string;
  breakdown: HoursPayPeriod['breakdown'];
}

/**
 * Shows one staff member's hours for a period, split by category.
 * @param data - Staff name, period, total decimal hours, and hours by category.
 * @example openModal(HoursBreakdownModal, summary)
 */
export default function HoursBreakdownModal(data: HoursBreakdownData) {
  return <Modal data={data} title={data.title} maxWidth="440px" content={HoursBreakdown} />;
}

/** Shows the selected staff and period breakdown inside the modal body. */
function HoursBreakdown({ data }: ModalContentProps<HoursBreakdownData, never>) {
  return <div className="hours-breakdown">
    <p className="subtitle">{data.subtitle}</p>
    {data.breakdown.length ? <>
      <div className="segments" role="img" aria-label={`Breakdown of ${data.total.toFixed(2)} hours`}>
        {data.breakdown.map(({ category, hours }) => <span
          key={category}
          className={`segment hours-category ${category}`}
          style={{ width: `${data.total > 0 ? (hours / data.total) * 100 : 0}%` }}
          aria-hidden="true"
        />)}
      </div>
      <dl className="categories">
        {data.breakdown.map(({ category, categoryLabel, hours }) => <div
          key={category}
          className={`category-row hours-category ${category}`}
        >
          <dt>{categoryLabel}</dt>
          <dd>{hours.toFixed(2)}</dd>
        </div>)}
      </dl>
    </> : <p className="empty">No hours recorded.</p>}
    <div className="total"><span className="total-label">Total</span><span>{data.total.toFixed(2)}</span></div>
  </div>;
}
