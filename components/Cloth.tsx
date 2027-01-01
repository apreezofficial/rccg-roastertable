'use client';
import { useId } from 'react';

/** Adire resist patterns, drawn in the current text colour. */
const PATTERNS = [
  // Rings, after the tied circles of adire oniko
  { size: 84, draw: <>{[10, 18, 26, 34].map((r) => <circle key={r} cx="42" cy="42" r={r} strokeDasharray="3.2 3.4" />)}<circle cx="42" cy="42" r="3.5" fill="currentColor" />{[[0, 0], [84, 0], [0, 84], [84, 84]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="9" />)}</> },
  // Crossed squares and leaves, after painted adire eleko
  { size: 72, draw: <><path d="M0 0h72v72H0zM36 0v72M0 36h72" /><path d="M4 4l28 28M32 4L4 32M40 40l28 28M68 40L40 68" /><path d="M54 5c8 8 8 18 0 26c-8-8-8-18 0-26zM18 41c8 8 8 18 0 26c-8-8-8-18 0-26z" /><path d="M54 9v18M18 45v18" /></> },
  // Fish scales
  { size: 48, draw: <>{[[0, 24], [48, 24], [24, 48], [24, 0], [0, 72], [48, 72]].map(([x, y]) => [22, 15, 8].map((r) => <path key={`${x}-${y}-${r}`} d={`M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0`} />))}</> },
  // Combed waves and seeds
  { size: 60, draw: <>{[8, 16, 24].map((y) => <path key={y} d={`M0 ${y}q15 -12 30 0t30 0`} />)}{[8, 23, 38, 53].map((x) => <circle key={x} cx={x} cy="42" r="2.6" fill="currentColor" />)}<path d="M0 33h60M0 52h60" strokeDasharray="5 4" /></> },
];

export function Cloth({ pattern = 0, className }: { pattern?: number; className?: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  const { size, draw } = PATTERNS[pattern % PATTERNS.length];
  return (
    <svg className={className} aria-hidden="true" width="100%" height="100%">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{draw}</g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** Number cards on a rail, like the hymn board by the pulpit. */
export function Tiles({ value }: { value: string }) {
  return <span className="tiles" aria-hidden="true">{[...value].map((c, i) => (c === ' ' ? <i key={i} /> : <b key={i}>{c}</b>))}</span>;
}
