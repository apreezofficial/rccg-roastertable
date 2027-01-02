'use client';
import { useId, useState } from 'react';
import { dutyCount, onWeek, WEEKDAYS, type Cell, type ColorKey, type Design, type Font, type Heading, type Line, type RosterDoc, type Style, type TemplateDoc } from '@/lib/roster';
import seeds from '@/backend/seed/templates.json';
import { Field } from './ui';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];
const move = <T,>(list: T[], from: number, to: number) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; };

export function DayPanel({ day, weekday, cell, people, template, onChange, onStep, onCopyRoles }: {
  day: number; weekday: number; cell: Cell; people: string[]; template: boolean;
  onChange: (cell: Cell, key: string) => void; onStep: (by: number) => void; onCopyRoles: () => void;
}) {
  const names = useId();
  const [open, setOpen] = useState(-1);
  const setLine = (i: number, part: Partial<Line>, key: string) => onChange({ ...cell, lines: cell.lines.map((l, n) => (n === i ? { ...l, ...part } : l)) }, `${key}${i}`);
  const week = ORDINALS[Math.floor((day - 1) / 7)];
  const toggleWeek = (i: number, n: number) => {
    const now = [1, 2, 3, 4, 5].filter((w) => onWeek(cell.lines[i], w));
    const next = now.includes(n) ? now.filter((w) => w !== n) : [...now, n].sort();
    if (next.length) setLine(i, { weeks: next.length === 5 ? undefined : next }, '');
  };
  return (
    <>
      <div className="day-head">
        <button className="icon" onClick={() => onStep(-1)} aria-label="Previous duty day">‹</button>
        <h2>{template ? `${week} ${WEEKDAYS[weekday]}` : `${WEEKDAYS[weekday]} ${day}`}</h2>
        <button className="icon" onClick={() => onStep(1)} aria-label="Next duty day">›</button>
      </div>
      <Field label="Programme"><input value={cell.title} maxLength={80} onChange={(e) => onChange({ ...cell, title: e.target.value }, 'title')} /></Field>
      <datalist id={names}>{people.map((p) => <option key={p} value={p} />)}</datalist>
      <div className="lines">
        {cell.lines.length > 0 && <div className="line line-head" aria-hidden="true"><span>Role</span><span>{template ? 'Usual person' : 'Name'}</span></div>}
        {cell.lines.map((line, i) => (
          <div className={onWeek(line, Math.floor((day - 1) / 7) + 1) ? 'line' : 'line off'} key={i}>
            <input className="role" value={line.role} maxLength={24} aria-label={`Role ${i + 1}`} onChange={(e) => setLine(i, { role: e.target.value }, 'role')} />
            <input value={line.name} maxLength={80} list={names} autoComplete="off" aria-label={`Name for ${line.role || `role ${i + 1}`}`} onChange={(e) => setLine(i, { name: e.target.value }, 'name')} />
            <button className="dots" aria-expanded={open === i} aria-label={`More for ${line.role || `role ${i + 1}`}`} onClick={() => setOpen(open === i ? -1 : i)}>⋯</button>
            {open === i && <div className="more">
              <button disabled={i === 0} onClick={() => { onChange({ ...cell, lines: move(cell.lines, i, i - 1) }, ''); setOpen(i - 1); }}>Up</button>
              <button disabled={i === cell.lines.length - 1} onClick={() => { onChange({ ...cell, lines: move(cell.lines, i, i + 1) }, ''); setOpen(i + 1); }}>Down</button>
              <button aria-pressed={line.beside} disabled={i === 0} onClick={() => setLine(i, { beside: !line.beside }, '')}>Same row</button>
              <button onClick={() => { onChange({ ...cell, lines: cell.lines.filter((_, n) => n !== i) }, ''); setOpen(-1); }}>Remove</button>
              {template && <div className="weeks" role="group" aria-label="Weeks of the month">{ORDINALS.map((o, n) => <button key={o} aria-pressed={onWeek(line, n + 1)} onClick={() => toggleWeek(i, n + 1)}>{o}</button>)}</div>}
            </div>}
          </div>
        ))}
      </div>
      <div className="stack">
        <button className="btn quiet" disabled={cell.lines.length >= 20} onClick={() => onChange({ ...cell, lines: [...cell.lines, { role: '', name: '', beside: false }] }, '')}>Add role</button>
        {template
          ? cell.lines.length > 0 && <small>Roles are for every {WEEKDAYS[weekday]}. Tap ⋯ to pick only some weeks. Faded ones are not on the {week}.</small>
          : cell.lines.length > 0 && <button className="btn quiet" onClick={onCopyRoles}>Use these roles every {WEEKDAYS[weekday]}</button>}
      </div>
    </>
  );
}

export function PagePanel({ doc, onChange }: { doc: RosterDoc | TemplateDoc; onChange: (part: Partial<RosterDoc>, key: string) => void }) {
  const setHeading = (i: number, part: Partial<Heading>, key: string) => onChange({ header: doc.header.map((h, n) => (n === i ? { ...h, ...part } : h)) }, `${key}${i}`);
  return (
    <>
      <Field label="Title" hint="{MONTH} and {YEAR} fill in by themselves."><input value={doc.title} maxLength={160} onChange={(e) => onChange({ title: e.target.value }, 'title')} /></Field>
      <fieldset><legend>Headings</legend>{doc.header.map((h, i) => (
        <div className="heading" key={i}>
          <input value={h.label} maxLength={40} aria-label={`Heading ${i + 1} label`} onChange={(e) => setHeading(i, { label: e.target.value }, 'hl')} />
          <button className="link" onClick={() => onChange({ header: doc.header.filter((_, n) => n !== i) }, '')} aria-label={`Remove ${h.label || 'heading'}`}>Remove</button>
          <textarea rows={2} value={h.value} maxLength={200} aria-label={h.label || `Heading ${i + 1}`} onChange={(e) => setHeading(i, { value: e.target.value }, 'hv')} />
          <label className="check"><input type="checkbox" checked={h.tint} onChange={(e) => setHeading(i, { tint: e.target.checked }, '')} /> Colour the words too</label>
        </div>
      ))}
        <button className="btn quiet" disabled={doc.header.length >= 8} onClick={() => onChange({ header: [...doc.header, { label: '', value: '', tint: false }] }, '')}>Add heading</button>
      </fieldset>
      <Field label="Note label"><input value={doc.noteLabel} maxLength={40} onChange={(e) => onChange({ noteLabel: e.target.value }, 'nl')} /></Field>
      <Field label="Note"><textarea rows={8} value={doc.note} maxLength={1500} onChange={(e) => onChange({ note: e.target.value }, 'note')} /></Field>
    </>
  );
}

// Picking a layout brings the colours and widths it was drawn with.
const preset = (design: Design) => seeds.find((t) => t.doc.style.design === design)!.doc.style as Style;
const DESIGNS: [Design, string][] = [['vestry', 'Vestry'], ['classic', 'Classic'], ['adire', 'Adire'], ['harvest', 'Harvest'], ['board', 'Hymn board']];
const FONTS: [Font, string][] = [['serif', 'Times'], ['sans', 'Clean'], ['slab', 'Slab']];
const COLORS: [ColorKey, string][] = [
  ['paper', 'Page'], ['title', 'Title'], ['label', 'Heading labels'], ['text', 'Names and dates'], ['role', 'Roles'], ['border', 'Lines'],
  ['headBg', 'Weekday bar'], ['headText', 'Weekday names'], ['sunday', 'Sunday column'], ['noteLabel', 'Note label'], ['note', 'Note'], ['time', 'Times'],
];

export function StylePanel({ style, onChange }: { style: Style; onChange: (style: Style, key: string) => void }) {
  return (
    <>
      <fieldset><legend>Layout</legend><div className="chips">{DESIGNS.map(([key, label]) => <button key={key} aria-pressed={style.design === key} onClick={() => onChange(preset(key), '')}>{label}</button>)}</div></fieldset>
      <fieldset><legend>Lettering</legend><div className="chips">{FONTS.map(([key, label]) => <button key={key} className={`f-${key}`} aria-pressed={style.font === key} onClick={() => onChange({ ...style, font: key }, '')}>{label}</button>)}</div></fieldset>
      <fieldset><legend>Colours</legend><div className="colors">{COLORS.map(([key, label]) => (
        <label key={key}><input type="color" value={style.colors[key]} onChange={(e) => onChange({ ...style, colors: { ...style.colors, [key]: e.target.value } }, key)} />{label}</label>
      ))}</div></fieldset>
      <fieldset><legend>Column widths</legend>{style.widths.map((w, i) => (
        <label className="slide" key={i}><span>{WEEKDAYS[i]}</span><input type="range" min={4} max={60} step={0.5} value={w} onChange={(e) => onChange({ ...style, widths: style.widths.map((x, n) => (n === i ? Number(e.target.value) : x)) }, `w${i}`)} /></label>
      ))}</fieldset>
    </>
  );
}

export function DutiesPanel({ doc }: { doc: RosterDoc }) {
  const counts = dutyCount(doc);
  const empty = Object.values(doc.cells).flatMap((c) => c.lines).filter((l) => !l.name.trim()).length;
  if (!counts.length) return <p>Names you add will be counted here, so you can share duties fairly.</p>;
  return (
    <>
      <ol className="duty-list">{counts.map(([name, n]) => <li key={name}><span>{name}</span><i style={{ width: `${(n / counts[0][1]) * 100}%` }} /><b>{n}</b></li>)}</ol>
      {empty > 0 && <p>{empty === 1 ? '1 duty has no name.' : `${empty} duties have no name.`}</p>}
    </>
  );
}
