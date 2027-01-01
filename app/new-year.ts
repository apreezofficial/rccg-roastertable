export const celebrationYear = 2027;

type CelebrationWindow = { start: number; end: number };
export type CelebrationState = 'regular' | 'countdown' | 'celebrating';

export function celebrationWindow(timeZone: string): CelebrationWindow {
  const date = new Intl.DateTimeFormat('en', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });

  function localMidnight(day: number) {
    // Find the first instant on or after the target local date. This also
    // handles time zones whose offset changes at midnight.
    let low = Date.UTC(celebrationYear, 0, day - 1);
    let high = Date.UTC(celebrationYear, 0, day + 1);
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      const parts = Object.fromEntries(date.formatToParts(middle).map(({ type, value }) => [type, value]));
      const localDate = Number(parts.year) * 10000 + Number(parts.month) * 100 + Number(parts.day);
      if (localDate < celebrationYear * 10000 + 100 + day) low = middle;
      else high = middle;
    }
    return high;
  }

  return { start: localMidnight(1), end: localMidnight(2) };
}

export function celebrationState(now: number, { start, end }: CelebrationWindow): CelebrationState {
  if (now < start) return start - now <= 7 * 86400000 ? 'countdown' : 'regular';
  return now < end ? 'celebrating' : 'regular';
}
