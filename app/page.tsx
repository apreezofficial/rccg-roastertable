'use client';

import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { celebrationState, celebrationWindow, type CelebrationState } from './new-year';
import { isRosterData, type RosterData } from './roster-data';

type RosterProps = {
  data: RosterData | null;
  failed: boolean;
  reload: () => void;
};

type FireworkRayStyle = CSSProperties & {
  '--angle': string;
  '--length': string;
};

const sparks = Array.from({ length: 24 }, (_, index) => ({
  left: (index * 137 + 19) % 100,
  top: (index * 53 + 12) % 90,
  size: index % 7 === 0 ? 5 : 2,
}));

function Icon({ kind }: { kind: 'calendar' | 'arrow' | 'spark' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'calendar' && <><rect x="4" y="6" width="16" height="15" rx="2" /><path d="M8 3v6m8-6v6M4 11h16m-12 5h2m4 0h2" /></>}
      {kind === 'arrow' && <path d="M12 4v15m-5-5 5 5 5-5" />}
      {kind === 'spark' && <path d="M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z" />}
    </svg>
  );
}

function Countdown({ remaining }: { remaining: number }) {
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const units: [string, number][] = [
    ['Days', Math.floor(seconds / 86400)],
    ['Hours', Math.floor(seconds / 3600) % 24],
    ['Minutes', Math.floor(seconds / 60) % 60],
    ['Seconds', seconds % 60],
  ];

  return (
    <div className="countdown" aria-label="Time until your local midnight">
      {units.map(([label, value]) => <div key={label}><strong>{String(value).padStart(2, '0')}</strong><span>{label}</span></div>)}
    </div>
  );
}

function Fireworks({ replay }: { replay: number }) {
  return (
    <div className={replay ? 'fireworks replay' : 'fireworks'} aria-hidden="true">
      {sparks.map(({ left, top, size }, index) => (
        <i className="star" key={index} style={{ left: left + '%', top: top + '%', width: size, height: size }} />
      ))}
      {[0, 1, 2].map((burst) => (
        <div className={'burst burst-' + burst} key={burst}>
          {Array.from({ length: 24 }, (_, ray) => {
            const style: FireworkRayStyle = {
              '--angle': (ray * 15) + 'deg',
              '--length': (ray % 3 === 0 ? 36 : 22) + '%',
            };
            return <i className="ray" key={ray} style={style} />;
          })}
        </div>
      ))}
    </div>
  );
}

function Roster({ data, failed, reload }: RosterProps) {
  const [team, setTeam] = useState('');
  const services = data?.services ?? [];
  const teams = [...new Set(services.flatMap(service => service.assignments.map(assignment => assignment.team)))].sort();
  const selectedTeam = teams.includes(team) ? team : '';
  const shown = services.map(service => ({
    ...service,
    assignments: selectedTeam ? service.assignments.filter(assignment => assignment.team === selectedTeam) : service.assignments,
  })).filter(service => !selectedTeam || service.assignments.length);

  return (
    <section className="roster" id="roster" aria-labelledby="roster-heading">
      <div className="roster-header">
        <div>
          <p className="eyebrow">PLAN YOUR SERVICE</p>
          <h2 id="roster-heading">Service roster</h2>
          <p>Find your team and see who’s serving at each service.</p>
        </div>
        {teams.length > 0 && (
          <label className="team-filter">Filter by team
            <select value={selectedTeam} onChange={event => setTeam(event.target.value)}>
              <option value="">All teams</option>
              {teams.map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
        )}
      </div>
      {!data || !shown.length ? (
        <div className="roster-empty" role="status">
          <span className="calendar-icon"><Icon kind="calendar" /></span>
          <div>
            <h3>{failed ? 'Couldn’t load the roster' : !data ? 'Loading the roster…' : 'No services scheduled yet'}</h3>
            {failed && <button className="retry" type="button" onClick={reload}>Try again</button>}
          </div>
        </div>
      ) : (
        shown.map(({ title, startsAt, assignments }, index) => (
          <article className="service" key={startsAt + title + index}>
            <h3>{title}</h3>
            <time dateTime={startsAt}>{new Intl.DateTimeFormat('en-NG', {
              timeZone: data.timezone, dateStyle: 'full', timeStyle: 'short',
            }).format(new Date(startsAt))} · {data.timezone.replaceAll('_', ' ')}</time>
            {assignments.length ? (
              <table>
                <thead><tr><th scope="col">Team</th><th scope="col">Role</th><th scope="col">Serving</th></tr></thead>
                <tbody>
                  {assignments.map(({ team, role, name }, row) => <tr key={row}><td>{team}</td><td>{role}</td><td>{name}</td></tr>)}
                </tbody>
              </table>
            ) : <p>Assignments haven’t been published yet.</p>}
          </article>
        ))
      )}
    </section>
  );
}

export default function Home() {
  const [pulse, setPulse] = useState(0);
  const [replay, setReplay] = useState(0);
  const [data, setData] = useState<RosterData | null>(null);
  const [failed, setFailed] = useState(false);
  const [clock, setClock] = useState<{ state: CelebrationState; remaining: number }>({ state: 'regular', remaining: 0 });

  useEffect(() => {
    const controller = new AbortController();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const window = celebrationWindow(timeZone);
    let clockOffset = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function updateClock() {
      clearTimeout(timer);
      const now = Date.now() + clockOffset;
      const state = celebrationState(now, window);
      const remaining = state === 'countdown' ? window.start - now : 0;
      setClock(current => current.state === state && current.remaining === remaining
        ? current : { state, remaining });

      const nextChange = state === 'countdown' ? remaining % 1000 || 1000
        : state === 'celebrating' ? window.end - now
        : window.start - 7 * 86400000 - now;
      const delay = nextChange > 0 ? Math.min(nextChange, 60000) : 60000;
      timer = setTimeout(updateClock, delay);
    }

    updateClock();
    document.addEventListener('visibilitychange', updateClock);

    const requestStartedAt = performance.now();
    fetch('/api/roster', { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('Roster unavailable');
        return response.json();
      })
      .then((roster: unknown) => {
        if (controller.signal.aborted) return;
        if (!isRosterData(roster)) throw new Error('Invalid roster');
        const roundTrip = performance.now() - requestStartedAt;
        clockOffset = roster.serverTime + roundTrip / 2 - Date.now();
        updateClock();
        setData(roster);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, [pulse]);

  const { state, remaining } = clock;
  const celebrating = state === 'celebrating';

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="/" aria-label="RCCG Service Roster home">
            <span className="brand-mark" aria-hidden="true">✦</span>
            <span><strong>RCCG</strong><small>Service Roster</small></span>
          </a>
          <nav aria-label="Main navigation"><a href="#roster"><Icon kind="calendar" /> Roster</a></nav>
        </div>
      </header>

      <main className="page">
        <section className={state === 'regular' ? 'hero standard' : 'hero festive'} aria-labelledby="hero-title">
          {state !== 'regular' && <Fireworks key={replay + state} replay={replay} />}
          <div className="hero-content">
            <p className="eyebrow"><Icon kind="spark" /> {state === 'regular' ? 'REDEEMED CHRISTIAN CHURCH OF GOD' : 'A NEW YEAR TO SERVE TOGETHER'}</p>
            <h1 id="hero-title">
              {celebrating ? <>Happy New Year<span>2027</span></> : state === 'countdown' ? <>Counting down to<span>2027</span></> : <>Ready to serve.</>}
            </h1>
            {state === 'countdown' ? <Countdown remaining={remaining} /> : (
              <p className="hero-description">{celebrating ? 'May the year ahead bring fresh joy, deeper faith, and new opportunities to serve together.' : 'See the service schedule and find your team’s next assignment.'}</p>
            )}
            <div className="hero-actions">
              <a className="primary" href="#roster">View roster <Icon kind="arrow" /></a>
              {celebrating && <button className="secondary" type="button" onClick={() => setReplay(count => count + 1)}><Icon kind="spark" /> Replay fireworks</button>}
            </div>
          </div>
        </section>

        <Roster data={data} failed={failed} reload={() => { setFailed(false); setPulse(count => count + 1); }} />
      </main>
      <footer className="footer">The Redeemed Christian Church of God</footer>
    </>
  );
}
