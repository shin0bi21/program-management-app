import type { ReactElement } from 'react';
import './HomepageWave.css';

interface HomepageWaveProps {
  side: 'left' | 'right';
}

/**
 * Draws a decorative, gently swaying brochure swoosh across the boundary between two homepage sections.
 * @param props.side - Page edge the swoosh grows from.
 * @example <HomepageWave side="right" /> // placed between two sections
 */
export default function HomepageWave({ side }: HomepageWaveProps): ReactElement {
  return (
    <div className={`homepage-wave homepage-wave--${side}`} aria-hidden="true">
      <svg viewBox="0 0 400 120" focusable="false">
        <path className="homepage-wave__cream" d="M400 8C320 2 240 30 140 52C100 61 60 66 24 66C70 76 124 86 186 96C262 108 330 114 400 114Z" />
        <path className="homepage-wave__orange" d="M400 32C334 28 272 46 204 60C172 67 140 72 104 72C150 82 204 92 262 99C322 106 362 108 400 108Z" />
        <path className="homepage-wave__navy" d="M400 58C352 56 312 66 272 75C248 80 228 83 200 83C236 90 278 96 322 100C354 103 382 104 400 104Z" />
      </svg>
    </div>
  );
}
