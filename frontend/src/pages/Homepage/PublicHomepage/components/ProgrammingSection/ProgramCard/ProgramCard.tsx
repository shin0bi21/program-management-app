import { Temporal } from 'temporal-polyfill';
import { getDate } from '../../../../../../common/utils/date';
import type { HomepageProgram } from '../../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import ProgramIllustration from './ProgramIllustration';
import './ProgramCard.css';

interface ProgramCardProps {
  program: HomepageProgram;
}

/**
 * Displays one public program in the brochure layout: illustration, title, age pill, description, and a dated list of upcoming Sessions.
 * @example <ProgramCard program={program} /> // program description and upcoming days
 */
export default function ProgramCard({ program }: ProgramCardProps) {
  return (
    <article className="program-card">
      <header className="program-card-head">
        <ProgramIllustration title={program.title} />
        <h3 className="program-title">{program.title}</h3>
        <p className="program-age">{formatAgeRange(program.minAge, program.maxAge)}</p>
      </header>
      <div className="program-copy-block">
        {program.description && <p className="program-copy">{program.description}</p>}
      </div>
      <div className="program-sessions">
        <p className="program-sessions-label">Upcoming</p>
        <UpcomingSessions sessions={program.sessions} />
      </div>
    </article>
  );
}

/**
 * Formats inclusive age bounds or an unrestricted label when either bound is absent.
 * @example formatAgeRange(12, 15) // 'Ages 12–15'
 */
function formatAgeRange(minAge: number | null, maxAge: number | null) {
  if (minAge === null || maxAge === null) return 'All Ages';
  if (minAge === maxAge) return `Age ${minAge}`;
  return `Ages ${minAge}–${maxAge}`;
}

/**
 * Lists the saved titles and dates for one program's upcoming sessions.
 * @param props.sessions - Upcoming sessions in date order.
 * @example <UpcomingSessions sessions={program.sessions} />
 */
function UpcomingSessions({ sessions }: Pick<HomepageProgram, 'sessions'>) {
  if (sessions.length === 0) {
    return <p className="section-status">No upcoming sessions scheduled.</p>;
  }

  return (
    <ul className="upcoming-rows" aria-label="Upcoming sessions">
      {sessions.map((session, index) => {
        const date = Temporal.PlainDate.from(session.date);
        const days = daysUntil(session.date);
        return (
          <li
            key={session.id}
            className={`next-session${index === 0 ? ' featured' : ''}`}
          >
            <time className="next-session-date" dateTime={session.date}>
              <span className="next-session-day">{date.day}</span>
              <span className="next-session-month">{date.toLocaleString('en-CA', { month: 'short' })}</span>
            </time>
            <div className="next-session-body">
              <p className="next-session-topic" title={session.title}>{session.title}</p>
              <span className="next-session-tag">
                {daysUntilLabel(days)}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Counts calendar days from local today to the saved Session date.
 * @param date - Saved YYYY-MM-DD business date.
 * @example On November 10, daysUntil('2026-11-11') returns 1.
 */
function daysUntil(date: string) {
  return Temporal.PlainDate.from(getDate()).until(date).days;
}

function daysUntilLabel(days: number): string {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}
