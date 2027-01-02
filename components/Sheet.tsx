import type { CSSProperties } from 'react';
import { fillTitle, legendOf, splitTimes, WEEKDAYS, weeksOf, type Cell, type Line, type RosterDoc } from '@/lib/roster';
import { Cloth } from './Cloth';
import './sheet.css';

export const SHEET_WIDTH = 1123;

type Props = { doc: RosterDoc; selected?: number; changed?: Set<number>; onPick?: (day: number) => void };

function Duty({ line }: { line: Line }) {
  return <span className="duty">{line.role && <b>{line.role}: </b>}{line.name}</span>;
}

function Duties({ cell }: { cell: Cell }) {
  // "Beside" roles share a row with the role before them.
  const rows: Line[][] = [];
  for (const line of cell.lines) {
    if (line.beside && rows.length) rows[rows.length - 1].push(line);
    else rows.push([line]);
  }
  return <div className="duty-rows" style={{ '--rows': Math.ceil(rows.length / 2) } as CSSProperties}>{rows.map((row, i) => <div className="duties" key={i}>{row.map((line, j) => <Duty key={j} line={line} />)}</div>)}</div>;
}

export function Sheet({ doc, selected, changed, onPick }: Props) {
  const { style } = doc;
  // Headings wait off the page until they have something to say.
  const headings = doc.header.filter((h) => h.value.trim());
  const legend = style.design === 'vestry' ? legendOf(doc.note) : null;
  const total = style.widths.reduce((a, b) => a + b, 0);
  const vars = Object.fromEntries(Object.entries(style.colors).map(([key, value]) => [`--s-${key}`, value])) as CSSProperties;
  return (
    <div className={`sheet d-${style.design} f-${style.font}`} style={{ ...vars, width: SHEET_WIDTH }}>
      <header>
        {style.design === 'adire' && <Cloth pattern={1} className="sheet-cloth" />}
        <h1>{fillTitle(doc.title, doc.year, doc.month)}</h1>
        {headings.length > 0 && (
          <p>{headings.map((h, i) => (
            <span key={i}>{h.label && <b>{h.label}: </b>}<span className={h.tint ? 'tint' : undefined}>{h.value}</span> </span>
          ))}</p>
        )}
      </header>
      <table>
        <colgroup>{style.widths.map((w, i) => <col key={i} style={{ width: `${(w / total) * 100}%` }} />)}</colgroup>
        <thead><tr>{WEEKDAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {weeksOf(doc.year, doc.month).map((week, w) => (
            <tr key={w}>{week.map((day, i) => {
              if (!day) return <td key={i} className="blank" />;
              const cell = doc.cells[day];
              const classes = [!cell?.title && !cell?.lines.length && 'free', day === selected && 'picked', changed?.has(day) && 'changed', i === 0 && 'sunday'].filter(Boolean).join(' ');
              const pick = onPick && {
                onClick: () => onPick(day),
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(day); }
                },
                tabIndex: 0, role: 'button', 'aria-pressed': day === selected, 'aria-label': `Edit ${WEEKDAYS[i]} ${day}${cell?.title ? `, ${cell.title}` : ''}`,
              };
              return (
                <td key={i} className={classes || undefined} {...pick}>
                  <div className="day"><span className="date">{day}</span>{cell?.title && <span className="programme"> {cell.title}</span>}</div>
                  {cell && <Duties cell={cell} />}
                </td>
              );
            })}</tr>
          ))}
        </tbody>
      </table>
      {(doc.note || doc.noteLabel) && (
        <footer>{doc.noteLabel && <b>{doc.noteLabel}: </b>}{legend
          ? <dl>{legend.map(([code, words], i) => <div key={i}><dt>{code}</dt><dd>{words}</dd></div>)}</dl>
          : splitTimes(doc.note).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part))}</footer>
      )}
    </div>
  );
}
