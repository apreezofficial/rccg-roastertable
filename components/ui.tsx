'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { message } from '@/lib/api';
import { MONTHS, type RosterDoc } from '@/lib/roster';
import { Sheet, SHEET_WIDTH } from './Sheet';

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}>
      <div className="dialog">
        <div className="dialog-head"><h2>{title}</h2><button type="button" className="icon" onClick={onClose} aria-label="Close">×</button></div>
        {children}
      </div>
    </dialog>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Confirm({ title, text, action, onYes, onClose }: { title: string; text: string; action: string; onYes: () => Promise<unknown>; onClose: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{text}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn quiet" onClick={onClose}>Cancel</button>
        <button className="btn danger" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await onYes(); onClose(); } catch (e) { setError(message(e)); setBusy(false); }
        }}>{action}</button>
      </div>
    </Dialog>
  );
}

export function MonthPicker({ year, month, onChange }: { year: number; month: number; onChange: (year: number, month: number) => void }) {
  return (
    <div className="pair">
      <Field label="Month"><select value={month} onChange={(e) => onChange(year, Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
      <Field label="Year"><select value={year} onChange={(e) => onChange(Number(e.target.value), month)}>
        {Array.from(new Set([year, ...Array.from({ length: 8 }, (_, i) => new Date().getFullYear() - 2 + i)])).sort().map((y) => <option key={y}>{y}</option>)}
      </select></Field>
    </div>
  );
}

/** Shows a sheet shrunk to the space it has, without letting it get smaller than minWidth. */
export function FitSheet({ minWidth = 0, ...sheet }: { minWidth?: number } & React.ComponentProps<typeof Sheet>) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const measure = () => setSize({ width: outer.current!.clientWidth, height: inner.current!.offsetHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(outer.current!);
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  const scale = Math.max(size.width, minWidth) / SHEET_WIDTH;
  return (
    <div ref={outer} className="fit" style={{ height: size.height * scale || undefined }}>
      <div style={{ width: SHEET_WIDTH * scale, height: size.height * scale, visibility: size.width ? 'visible' : 'hidden' }}>
        <div ref={inner} style={{ width: SHEET_WIDTH, transform: `scale(${scale})`, transformOrigin: '0 0' }}><Sheet {...sheet} /></div>
      </div>
    </div>
  );
}

export const nextMonth = () => {
  const d = new Date();
  return d.getMonth() === 11 ? { year: d.getFullYear() + 1, month: 1 } : { year: d.getFullYear(), month: d.getMonth() + 2 };
};
export const monthName = (doc: Pick<RosterDoc, 'year' | 'month'>) => `${MONTHS[doc.month - 1]} ${doc.year}`;
