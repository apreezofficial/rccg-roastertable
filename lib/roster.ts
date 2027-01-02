/** weeks is only used in templates: [1] means just the 1st such day of the month. Without it, every week. */
export type Line = { role: string; name: string; beside: boolean; weeks?: number[] };
export type Cell = { title: string; lines: Line[] };
export type Heading = { label: string; value: string; tint: boolean };
export type Design = 'vestry' | 'classic' | 'adire' | 'harvest' | 'board';
export type Font = 'serif' | 'sans' | 'slab';
export type ColorKey =
  | 'paper' | 'title' | 'label' | 'text' | 'role' | 'border'
  | 'headBg' | 'headText' | 'sunday' | 'noteLabel' | 'note' | 'time';
export type Style = { design: Design; font: Font; colors: Record<ColorKey, string>; widths: number[] };
type Page = { title: string; header: Heading[]; noteLabel: string; note: string; style: Style };
export type TemplateDoc = Page & { week: { titles: string[]; lines: Line[] }[] };
export type RosterDoc = Page & { year: number; month: number; cells: Record<number, Cell> };

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
export const weekdayOf = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).getUTCDay();
/** 0 for the first such weekday in the month, 1 for the second, and so on. */
export const nth = (day: number) => Math.floor((day - 1) / 7);

/** Rows of seven dates, Sunday first. 0 is a blank square. */
export function weeksOf(year: number, month: number): number[][] {
  const blanks = weekdayOf(year, month, 1);
  const total = daysIn(year, month);
  return Array.from({ length: Math.ceil((blanks + total) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, i) => {
      const day = week * 7 + i - blanks + 1;
      return day >= 1 && day <= total ? day : 0;
    }));
}

const page = ({ title, header, noteLabel, note, style }: Page): Page => ({ title, header, noteLabel, note, style });

export const onWeek = (line: Line, week: number) => !line.weeks?.length || line.weeks.includes(week);

export function fromTemplate(template: TemplateDoc, year: number, month: number): RosterDoc {
  const cells: Record<number, Cell> = {};
  for (let day = 1; day <= daysIn(year, month); day++) {
    const plan = template.week[weekdayOf(year, month, day)];
    const title = plan.titles[nth(day)] ?? '';
    const lines = plan.lines.filter((l) => onWeek(l, nth(day) + 1)).map(({ role, name, beside }) => ({ role, name, beside }));
    if (title || lines.length) cells[day] = { title, lines };
  }
  return { ...page(template), year, month, cells };
}

/** Moves a roster to another month: the 2nd Sunday takes what was on the 2nd Sunday. */
export function moveMonth(doc: RosterDoc, year: number, month: number, keepNames: boolean): RosterDoc {
  const cells: Record<number, Cell> = {};
  for (let day = 1; day <= daysIn(year, month); day++) {
    const weekday = weekdayOf(year, month, day);
    const first = 1 + ((weekday - weekdayOf(doc.year, doc.month, 1) + 7) % 7);
    const exact = doc.cells[first + nth(day) * 7];
    // A fifth week the old month did not have copies the week before it, without the names.
    const source = exact ?? (first + nth(day) * 7 > daysIn(doc.year, doc.month) ? doc.cells[first + (nth(day) - 1) * 7] : undefined);
    if (source) cells[day] = { title: source.title, lines: source.lines.map((l) => ({ ...l, name: keepNames && exact ? l.name : '' })) };
  }
  return { ...doc, year, month, cells };
}

/** Puts new roles on a day and keeps its names: by role first, then by position for a role that was renamed. */
export function withRoles(old: Line[], roles: Line[]): Line[] {
  const used = new Set<number>();
  const take = (at: number) => (at < 0 ? undefined : (used.add(at), old[at].name));
  const names = roles.map((line) => take(old.findIndex((o, i) => o.role === line.role && !used.has(i))));
  return roles.map((line, i) => ({ ...line, name: names[i] ?? (i < old.length && !used.has(i) ? take(i) : '') ?? '' }));
}

export const fillTitle = (title: string, year: number, month: number) =>
  title.replaceAll('{MONTH}', MONTHS[month - 1].toUpperCase()).replaceAll('{Month}', MONTHS[month - 1]).replaceAll('{YEAR}', String(year));

const TIME = /(\d{1,2}(?::\d{2})?(?:\s*[-–]\s*\d{1,2}(?::\d{2})?)?\s*(?:am|pm|mins?|minutes|hours?|hrs?)\b)/i;
/** Splits a note so its times can be coloured. Odd items are times. */
export const splitTimes = (note: string) => note.split(TIME);

/** Reads a note such as "OH- OPEN HEAVEN, B- BENEDICTION" as pairs, or null when it is ordinary writing. */
export function legendOf(note: string): [string, string][] | null {
  const parts = note.split(',').map((p) => p.trim().match(/^([A-Z]{1,5})\s*[-–:]\s*(.+)$/));
  return parts.length > 2 && parts.every(Boolean) ? parts.map((m) => [m![1], m![2]]) : null;
}

/** How many duties each person has in the month, busiest first. */
export function dutyCount(doc: RosterDoc): [string, number][] {
  const counts = new Map<string, number>();
  for (const cell of Object.values(doc.cells)) {
    for (const { name } of cell.lines) if (name.trim()) counts.set(name.trim(), (counts.get(name.trim()) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
