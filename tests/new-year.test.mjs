import { test } from 'node:test';
import assert from 'node:assert/strict';
import { celebrationState, celebrationWindow } from '../app/new-year.mjs';

const windows = [
  ['Pacific/Kiritimati', '2026-12-31T10:00:00Z', '2027-01-01T10:00:00Z'],
  ['Africa/Lagos', '2026-12-31T23:00:00Z', '2027-01-01T23:00:00Z'],
  ['Asia/Kathmandu', '2026-12-31T18:15:00Z', '2027-01-01T18:15:00Z'],
  ['America/Los_Angeles', '2027-01-01T08:00:00Z', '2027-01-02T08:00:00Z'],
  ['Pacific/Pago_Pago', '2027-01-01T11:00:00Z', '2027-01-02T11:00:00Z'],
];

for (const [zone, first, last] of windows) {
  test(`New Year follows both local midnight boundaries in ${zone}`, () => {
    const window = celebrationWindow(zone);
    assert.equal(window.start, Date.parse(first));
    assert.equal(window.end, Date.parse(last));
    assert.equal(celebrationState(window.start - 7 * 86400000 - 1, window), 'regular');
    assert.equal(celebrationState(window.start - 7 * 86400000, window), 'countdown');
    assert.equal(celebrationState(window.start - 1, window), 'countdown');
    assert.equal(celebrationState(window.start, window), 'celebrating');
    assert.equal(celebrationState(window.end - 1, window), 'celebrating');
    assert.equal(celebrationState(window.end, window), 'regular');
  });
}
