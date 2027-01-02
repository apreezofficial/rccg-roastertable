import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { daysIn, dutyCount, fillTitle, fromTemplate, legendOf, moveMonth, splitTimes, weeksOf, withRoles, type TemplateDoc } from '../lib/roster';

const seeds = JSON.parse(readFileSync('backend/seed/templates.json', 'utf8')) as { name: string; doc: TemplateDoc }[];
const template = seeds.find((t) => t.name === 'Wednesday Calendar')!.doc;

test('June 2025 matches the printed calendar', () => {
  const weeks = weeksOf(2025, 6);
  assert.deepEqual(weeks.map((w) => w[0]), [1, 8, 15, 22, 29]);
  assert.deepEqual(weeks[4], [29, 30, 0, 0, 0, 0, 0]);
  const { cells } = fromTemplate(template, 2025, 6);
  assert.deepEqual([1, 8, 15, 22, 29].map((d) => cells[d].title), ['THANKSGIVING SERVICE', 'CARE SERVICE', 'WORSHIP SERVICE', 'ANOINTING SERVICE', 'ANOINTING SERVICE']);
  assert.deepEqual([4, 11, 18, 25].map((d) => cells[d].title), ['FAITH CLINIC', 'DIGGING DEEP', 'FAITH CLINIC', 'DIGGING DEEP']);
  assert.equal(cells[2], undefined);
});

test('every month from 2024 to 2032 has each date once, in the right column', () => {
  for (let year = 2024; year <= 2032; year++) for (let month = 1; month <= 12; month++) {
    const weeks = weeksOf(year, month);
    assert.deepEqual(weeks.flat().filter(Boolean), Array.from({ length: daysIn(year, month) }, (_, i) => i + 1));
    weeks.forEach((w) => w.forEach((d, i) => d && assert.equal(new Date(year, month - 1, d).getDay(), i)));
  }
  assert.equal(daysIn(2028, 2), 29);
  assert.equal(weeksOf(2026, 8).length, 6);
});

test('moving month lines up weekdays', () => {
  const june = fromTemplate(template, 2025, 6);
  june.cells[8].lines[0].name = 'Ada';
  const july = moveMonth(june, 2025, 7, true);
  assert.equal(july.cells[13].title, 'CARE SERVICE');
  assert.equal(july.cells[13].lines[0].name, 'Ada');
  assert.equal(moveMonth(june, 2025, 7, false).cells[13].lines[0].name, '');
  assert.equal(july.cells[30].title, 'DIGGING DEEP');
  assert.equal(june.cells[8].lines[0].name, 'Ada');
  assert.deepEqual(dutyCount(july), [['Ada', 1]]);
});

test('title and note', () => {
  assert.equal(fillTitle(template.title, 2025, 6), 'JUNE 2025 MINISTERS’ CALENDAR');
  const times = splitTimes(template.note).filter((_, i) => i % 2);
  assert.deepEqual(times, ['9-9:15 AM', '9:15-10:15 AM', '10:16 AM', '15 mins', '5 mins', '5 mins', '5 mins', '5 mins', '5 min', '40 mins']);
});

test('copied roles keep names', () => {
  const day = (...pairs: string[]) => pairs.map((p) => ({ role: p.split(' ')[0], name: p.split(' ')[1] ?? '', beside: false }));
  const names = (roles: string[]) => withRoles(day('OH Ada', 'P', 'P Bola', 'A Chidi'), day(...roles)).map((l) => l.name);
  assert.deepEqual(names(['OH', 'P', 'P', 'ANN']), ['Ada', '', 'Bola', 'Chidi']);
  assert.deepEqual(names(['A', 'OH', 'P', 'P']), ['Chidi', 'Ada', '', 'Bola']);
  assert.deepEqual(names(['OH', 'CHOIR', 'P', 'P', 'A']), ['Ada', '', '', 'Bola', 'Chidi']);
});

test('the default template gives January 2027 its Sundays, roles and weekdays', () => {
  const { cells } = fromTemplate(seeds[0].doc, 2027, 1);
  assert.deepEqual([3, 10, 17, 24, 31].map((d) => cells[d].title), ['THANKSGIVING SERVICE', 'MEGA SUNDAY/SALVATION SERVICE', 'YOUTH/BREAKTHROUGH SERVICE', 'ANOINTING SERVICE', 'ANOINTING SERVICE']);
  const roles = (d: number) => cells[d].lines.map((l) => l.role).join(' ');
  assert.equal(roles(3), 'OH OP T CHT CP A O M TH B');
  for (const d of [10, 17, 24, 31]) assert.equal(roles(d), 'OH OP CHT CP A O M B');
  assert.deepEqual(Object.keys(cells).filter((d) => cells[Number(d)].title === 'DIGGING DEEP').map(Number), [5, 12, 19, 26]);
  assert.deepEqual(Object.keys(cells).filter((d) => cells[Number(d)].title === 'FAITH CLINIC').map(Number), [7, 14, 21, 28]);
  assert.ok(!('weeks' in cells[3].lines[2]));
  assert.ok(seeds.every((t) => t.doc.week.every((w) => w.lines.every((l) => l.name === ''))));
});

test('a list of codes becomes a legend, ordinary notes do not', () => {
  const legend = legendOf(seeds[0].doc.note)!;
  assert.equal(legend.length, 10);
  assert.deepEqual(legend[3], ['CHT', 'CONGREGATIONAL HYMN & TITLE']);
  assert.equal(legendOf(template.note), null);
  assert.equal(legendOf('Come early, please'), null);
});
