'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, message, type Roster, type Template } from '@/lib/api';
import { saveImage, savePdf } from '@/lib/export';
import { daysIn, fromTemplate, moveMonth, nth, weekdayOf, withRoles, type Cell, type RosterDoc, type TemplateDoc } from '@/lib/roster';
import { useApp } from './App';
import { AiPanel, type Proposal } from './AiPanel';
import { DayPanel, DutiesPanel, PagePanel, StylePanel } from './panels';
import { Sheet, SHEET_WIDTH } from './Sheet';
import { Dialog, FitSheet, MonthPicker, monthName } from './ui';

type Doc = RosterDoc | TemplateDoc;
type Kind = 'roster' | 'template';
type Loaded = { version: number; doc: Doc; name: string; people: string[] };
const isRoster = (doc: Doc): doc is RosterDoc => 'cells' in doc;

export function EditorPage({ kind, id }: { kind: Kind; id: number }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!id) return setError('That page does not exist.');
    api<Roster & Template>('GET', `${kind}s/${id}`).then(
      (r) => setLoaded({ version: r.version, doc: r.doc, name: r.name ?? '', people: r.people ?? [] }),
      (e) => setError(message(e)),
    );
  }, [kind, id]);
  if (error) return <main className="waiting"><p>{error}</p><a className="btn" href={kind === 'roster' ? '/' : '/templates/'}>Go back</a></main>;
  return loaded ? <Editor kind={kind} id={id} start={loaded} /> : <main className="waiting"><p>Loading…</p></main>;
}

/** Undo history. Quick edits to the same thing join into one step. */
function useHistory(start: Doc) {
  const [state, setState] = useState({ past: [] as Doc[], doc: start, future: [] as Doc[] });
  const last = useRef({ key: '', at: 0 });
  const change = useCallback((next: Doc, key = '') => {
    const join = key !== '' && key === last.current.key && Date.now() - last.current.at < 1200;
    last.current = { key, at: Date.now() };
    setState((s) => ({ past: join ? s.past : [...s.past.slice(-99), s.doc], doc: next, future: [] }));
  }, []);
  const undo = useCallback(() => {
    last.current.key = '';
    setState((s) => (s.past.length ? { past: s.past.slice(0, -1), doc: s.past[s.past.length - 1], future: [s.doc, ...s.future] } : s));
  }, []);
  const redo = useCallback(() => {
    last.current.key = '';
    setState((s) => (s.future.length ? { past: [...s.past, s.doc], doc: s.future[0], future: s.future.slice(1) } : s));
  }, []);
  return { ...state, change, undo, redo };
}

// Templates are previewed on June 2025, a tidy month that starts on a Sunday.
const SAMPLE = { year: 2025, month: 6 };

function Editor({ kind, id, start }: { kind: Kind; id: number; start: Loaded }) {
  const { me, toast } = useApp();
  const router = useRouter();
  const { doc, past, future, change, undo, redo } = useHistory(start.doc);
  const [name, setName] = useState(start.name);
  const [saved, setSaved] = useState({ doc: start.doc, name: start.name, version: start.version });
  const [day, setDay] = useState(() => {
    const first = isRoster(start.doc) ? 1 + ((7 - weekdayOf(start.doc.year, start.doc.month, 1)) % 7) : 1;
    return first;
  });
  const [tab, setTab] = useState('day');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState('');
  const [exporting, setExporting] = useState(false);
  const [moving, setMoving] = useState<{ year: number; month: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const home = kind === 'roster' ? '/' : '/templates/';
  const dirty = doc !== saved.doc || name !== saved.name;

  const asRoster = (d: Doc) => (isRoster(d) ? d : fromTemplate(d, SAMPLE.year, SAMPLE.month));
  const sheet = useMemo(() => asRoster(doc), [doc]);
  const proposed = useMemo(() => proposal && asRoster(proposal.doc), [proposal]);
  const changed = useMemo(() => {
    const days = new Set<number>();
    if (proposed) for (let d = 1; d <= 31; d++) if (JSON.stringify(proposed.cells[d]) !== JSON.stringify(sheet.cells[d])) days.add(d);
    return days;
  }, [proposed, sheet]);
  const weekday = weekdayOf(sheet.year, sheet.month, day);
  // A template's panel shows every role for the weekday, including ones for other weeks.
  const cell: Cell = isRoster(doc) ? doc.cells[day] ?? { title: '', lines: [] } : { title: doc.week[weekday].titles[nth(day)] ?? '', lines: doc.week[weekday].lines };

  function setCell(next: Cell, key: string) {
    if (isRoster(doc)) return change({ ...doc, cells: { ...doc.cells, [day]: next } }, `${day}${key}`);
    const week = doc.week.map((plan, i) => {
      if (i !== weekday) return plan;
      const titles = Array.from({ length: Math.max(plan.titles.length, nth(day) + 1) }, (_, n) => (n === nth(day) ? next.title : plan.titles[n] ?? ''));
      while (titles.length && !titles[titles.length - 1]) titles.pop();
      return { titles, lines: next.lines };
    });
    change({ ...doc, week }, `${day}${key}`);
  }

  /** Gives every same weekday these roles, keeping names already filled in. */
  function copyRoles() {
    if (!isRoster(doc)) return;
    const cells = { ...doc.cells };
    for (let d = 1; d <= daysIn(doc.year, doc.month); d++) {
      if (d === day || weekdayOf(doc.year, doc.month, d) !== weekday) continue;
      cells[d] = { title: cells[d]?.title ?? '', lines: withRoles(cells[d]?.lines ?? [], cell.lines) };
    }
    change({ ...doc, cells });
    toast('Roles copied. Undo brings the old ones back.');
  }

  const save = useCallback(async () => {
    if (busy || proposal) return;
    setBusy('save');
    try {
      const done = await api<Roster & Template>('PUT', `${kind}s/${id}`, { version: saved.version, doc, name });
      setSaved({ doc, name, version: done.version });
      toast('Saved');
    } catch (e) {
      toast(message(e));
    } finally {
      setBusy('');
    }
  }, [busy, proposal, kind, id, saved.version, doc, name, toast]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') { e.preventDefault(); void save(); }
      if (key === 'z' && !proposal) { e.preventDefault(); (e.shiftKey ? redo : undo)(); }
    };
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('keydown', keys);
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('keydown', keys); window.removeEventListener('beforeunload', warn); };
  }, [save, undo, redo, dirty, proposal]);

  // Shrinks a long month so it prints on one page.
  useEffect(() => {
    const fit = () => paper.current?.style.setProperty('--print-zoom', String(Math.min(1055 / SHEET_WIDTH, 728 / paper.current.offsetHeight)));
    window.addEventListener('beforeprint', fit);
    return () => window.removeEventListener('beforeprint', fit);
  }, []);

  async function output(kindOf: 'pdf' | 'image') {
    setExporting(false);
    setBusy(kindOf);
    try {
      await (kindOf === 'pdf' ? savePdf : saveImage)(paper.current!.firstElementChild as HTMLElement, sheet);
    } catch {
      toast('That did not work. Try Print instead.');
    } finally {
      setBusy('');
    }
  }

  function step(by: number) {
    const total = daysIn(sheet.year, sheet.month);
    const filled = Array.from({ length: total }, (_, i) => i + 1).filter((d) => sheet.cells[d]?.lines.length || sheet.cells[d]?.title);
    const next = by > 0 ? filled.find((d) => d > day) ?? filled[0] : filled.findLast((d) => d < day) ?? filled[filled.length - 1];
    if (next) setDay(next);
  }

  const tabs = [['day', 'Day'], ['page', 'Page'], ['style', 'Style'], ...(kind === 'roster' ? [['duties', 'Duties']] : []), ['ai', 'Ask AI']];

  return (
    <div className="editor">
      <header className="editbar">
        <button className="icon" onClick={() => (dirty ? setLeaving(true) : router.push(home))} aria-label="Back">←</button>
        {kind === 'roster'
          ? <button className="month" onClick={() => setMoving({ year: sheet.year, month: sheet.month })} disabled={!!proposal} aria-label={`${monthName(sheet)}, change month`}><span className="long">{monthName(sheet)}</span><span className="short">{monthName(sheet).replace(/^(...)\S*/, '$1')}</span></button>
          : <input className="month" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Template name" />}
        <span className="gap" />
        <button className="icon" onClick={undo} disabled={!past.length || !!proposal} aria-label="Undo">↺</button>
        <button className="icon" onClick={redo} disabled={!future.length || !!proposal} aria-label="Redo">↻</button>
        {kind === 'roster' && (
          <div className="menu" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setExporting(false)} onKeyDown={(e) => e.key === 'Escape' && setExporting(false)}>
            <button className="btn ghost" aria-expanded={exporting} disabled={!!busy || !!proposal} onClick={() => setExporting(!exporting)}>{busy === 'pdf' || busy === 'image' ? 'Making…' : 'Export'}</button>
            {exporting && <div className="menu-list"><button onClick={() => output('pdf')}>PDF</button><button onClick={() => output('image')}>Picture</button><button onClick={() => { setExporting(false); window.print(); }}>Print</button></div>}
          </div>
        )}
        <button className="btn" onClick={save} disabled={!dirty || !!busy || !!proposal}>{busy === 'save' ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
      </header>

      <div className="canvas">
        <FitSheet minWidth={760} doc={proposed ?? sheet} selected={proposal ? undefined : day} changed={changed} onPick={proposal ? undefined : (d) => { setDay(d); setTab('day'); }} />
      </div>

      <aside className="panel">
        {proposal ? (
          <div className="proposal">
            <h2>Keep this?</h2>
            <p>{proposal.summary || 'The AI changed the sheet.'}</p>
            <div className="actions"><button className="btn quiet" onClick={() => setProposal(null)}>Undo</button><button className="btn" onClick={() => { change(proposal.doc); setProposal(null); toast('Kept. Save when you are ready.'); }}>Keep it</button></div>
          </div>
        ) : <>
          <div className="tabs" role="tablist">{tabs.map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
          <div className="panel-body" role="tabpanel">
            {tab === 'day' && <DayPanel key={day} day={day} weekday={weekday} cell={cell} people={start.people} template={kind === 'template'} onChange={setCell} onStep={step} onCopyRoles={copyRoles} />}
            {tab === 'page' && <PagePanel doc={doc} onChange={(part, key) => change({ ...doc, ...part } as Doc, key)} />}
            {tab === 'style' && <StylePanel style={doc.style} onChange={(style, key) => change({ ...doc, style } as Doc, key)} />}
            {tab === 'duties' && <DutiesPanel doc={sheet} />}
            {/* Kept mounted so a typed request survives switching tabs. */}
            <div hidden={tab !== 'ai'}><AiPanel on={me.ai} kind={kind} id={id} doc={doc} onProposal={setProposal} /></div>
          </div>
        </>}
      </aside>

      <div className="paper" ref={paper} aria-hidden="true"><Sheet doc={sheet} /></div>

      {moving && isRoster(doc) && (
        <Dialog title="Change month" onClose={() => setMoving(null)}>
          <MonthPicker {...moving} onChange={(year, month) => setMoving({ year, month })} />
          <p>Each Sunday’s duties move to the same Sunday in the new month.</p>
          <div className="actions"><button className="btn" onClick={() => { change(moveMonth(doc, moving.year, moving.month, true)); setDay(1); setMoving(null); }}>Change month</button></div>
        </Dialog>
      )}
      {leaving && (
        <Dialog title="Leave without saving?" onClose={() => setLeaving(false)}>
          <p>Your latest changes are not saved yet.</p>
          <div className="actions"><button className="btn quiet" onClick={() => router.push(home)}>Leave</button><button className="btn" onClick={() => setLeaving(false)}>Keep editing</button></div>
        </Dialog>
      )}
    </div>
  );
}
