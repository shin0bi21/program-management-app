import type { ReactElement } from 'react';

type IllustrationKind = 'sun' | 'path' | 'conversation';

// Brochure artwork by program title; programs without a match show none.
const ILLUSTRATIONS: Record<string, IllustrationKind> = {
  'future ready': 'sun',
  'job readiness': 'path',
  'drop in': 'conversation',
};

const SUN_RAY_ANGLES = Array.from({ length: 12 }, (_, index) => index * 30);

interface ProgramIllustrationProps {
  title: string;
}

/**
 * Draws the brochure illustration for a program in brand yellow, or nothing for unmatched titles.
 * @param props.title - Saved program title, matched case-insensitively.
 * @example <ProgramIllustration title="Future Ready" /> // sun
 */
export default function ProgramIllustration({ title }: ProgramIllustrationProps): ReactElement | null {
  const kind = ILLUSTRATIONS[title.trim().toLowerCase()];
  if (!kind) return null;

  return (
    <svg className={`program-illustration program-illustration--${kind}`} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      {kind === 'sun' && <Sun />}
      {kind === 'path' && <WindingPath />}
      {kind === 'conversation' && <Conversation />}
    </svg>
  );
}

/** Draws a filled sun with twelve rounded rays. @example <Sun /> */
function Sun(): ReactElement {
  return (
    <g>
      <circle cx="60" cy="60" r="27" className="program-illustration__fill" />
      {SUN_RAY_ANGLES.map(angle => (
        <line
          key={angle}
          x1="60" y1="20" x2="60" y2="8"
          transform={`rotate(${angle} 60 60)`}
          className="program-illustration__line"
        />
      ))}
    </g>
  );
}

/** Draws a road winding past map pins up to a flagged summit. @example <WindingPath /> */
function WindingPath(): ReactElement {
  return (
    <g>
      <path d="M58 40 78 14l20 26" className="program-illustration__line program-illustration__line--thin" />
      <path d="M78 14V4l9 4-9 4" className="program-illustration__line program-illustration__line--thin" />
      <path d="M18 112c20-6 34-16 24-28s-8-22 14-26 24-10 22-18" className="program-illustration__road" />
      <path d="M18 112c20-6 34-16 24-28s-8-22 14-26 24-10 22-18" className="program-illustration__road-line" />
      <Pin x={40} y={78} />
      <Pin x={70} y={50} />
      <Pin x={22} y={100} />
    </g>
  );
}

/**
 * Draws one map pin whose point rests on the given location.
 * @param props.x - Horizontal position of the pin point.
 * @param props.y - Vertical position of the pin point.
 * @example <Pin x={40} y={78} />
 */
function Pin({ x, y }: { x: number; y: number }): ReactElement {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0c-5-7-8-11-8-15a8 8 0 0 1 16 0c0 4-3 8-8 15Z" className="program-illustration__fill" />
      <circle cx="0" cy="-15" r="3" fill="var(--color-white)" />
    </g>
  );
}

/** Draws two overlapping chat bubbles for an open hangout. @example <Conversation /> */
function Conversation(): ReactElement {
  return (
    <g>
      <path d="M14 26h56a8 8 0 0 1 8 8v26a8 8 0 0 1-8 8H38l-14 12V68h-10a8 8 0 0 1-8-8V34a8 8 0 0 1 8-8Z" className="program-illustration__fill" />
      <path d="M50 58h48a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8h-6v12L80 98H50a8 8 0 0 1-8-8V66a8 8 0 0 1 8-8Z" className="program-illustration__outline" />
      <circle cx="62" cy="78" r="3.5" className="program-illustration__fill" />
      <circle cx="74" cy="78" r="3.5" className="program-illustration__fill" />
      <circle cx="86" cy="78" r="3.5" className="program-illustration__fill" />
    </g>
  );
}
