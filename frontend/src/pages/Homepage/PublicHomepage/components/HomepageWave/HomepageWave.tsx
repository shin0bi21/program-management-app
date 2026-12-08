import type { ReactElement } from 'react';
import './HomepageWave.css';

interface HomepageWaveProps {
  side: 'left' | 'right';
}

/**
 * Draws a decorative brochure wave washing in from one page edge across the boundary between two homepage sections.
 * @param props.side - Page edge the wave washes in from.
 * @example <HomepageWave side="right" /> // placed between two sections
 */
export default function HomepageWave({ side }: HomepageWaveProps): ReactElement {
  return (
    <div className={`homepage-wave homepage-wave--${side}`} aria-hidden="true">
      <svg viewBox="0 0 120 600" preserveAspectRatio="none" focusable="false">
        <path className="homepage-wave__cream" d="M120 0C120 110 16 150 16 290S120 470 120 600Z" />
        <path className="homepage-wave__orange" d="M120 70C120 170 46 214 46 330S120 500 120 600Z" />
        <path className="homepage-wave__navy" d="M120 150C120 240 76 282 76 380S120 520 120 600Z" />
      </svg>
    </div>
  );
}
