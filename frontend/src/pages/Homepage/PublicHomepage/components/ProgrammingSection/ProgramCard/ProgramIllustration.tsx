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

/** Draws a road winding from a map pin up to a flagged mountain summit. @example <WindingPath /> */
function WindingPath(): ReactElement {
  return (
    <g>
      <path d="M50 64 82 20l32 44Z" className="program-illustration__mountain" />
      <path d="M82 20V4" className="program-illustration__line program-illustration__line--thin" />
      <path d="M82 4h16l-5 6 5 6H82Z" className="program-illustration__fill" />
      <path d="M18 104c22 0 34-8 26-18s4-16 22-16 16-4 16-8" className="program-illustration__road" />
      <g transform="translate(18 104)">
        <path d="M0 0c-6-8-10-13-10-18a10 10 0 0 1 20 0c0 5-4 10-10 18Z" className="program-illustration__pin" />
        <circle cx="0" cy="-18" r="4" fill="var(--color-white)" />
      </g>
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
