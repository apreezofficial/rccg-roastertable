'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, message, type Me } from '@/lib/api';
import { MONTHS, WEEKDAYS } from '@/lib/roster';
import { Cloth, Tiles } from './Cloth';
import { Dialog, Field } from './ui';

type Context = { me: Me; user: NonNullable<Me['user']>; isSuper: boolean; refresh: () => Promise<void>; toast: (text: string) => void };
const AppContext = createContext<Context | null>(null);
export const useApp = () => useContext(AppContext)!;

export function App({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const path = usePathname();

  const refresh = useCallback(async () => {
    try {
      setMe(await api<Me>('GET', 'me'));
      setError('');
    } catch (e) {
      setError(message(e));
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setNote(text);
    timer.current = setTimeout(() => setNote(''), 5000);
  }, []);

  if (!me) return <main className="waiting">{error ? <><p>{error}</p><button className="btn" onClick={refresh}>Try again</button></> : <p>Loading…</p>}</main>;
  if (!me.user) return <Entrance setup={me.needsSetup} onDone={setMe} />;

  const editing = /^\/(roster|template)\/?$/.test(path);
  return (
    <AppContext.Provider value={{ me, user: me.user, isSuper: me.user.role === 'super', refresh, toast }}>
      {!editing && <TopBar me={me} path={path} onMe={setMe} toast={toast} />}
      {children}
      <div role="status" className={note ? 'toast show' : 'toast'}>{note}</div>
    </AppContext.Provider>
  );
}

function TopBar({ me, path, onMe, toast }: { me: Me; path: string; onMe: (me: Me) => void; toast: (t: string) => void }) {
  const [account, setAccount] = useState(false);
  const [error, setError] = useState('');
  const links = [['/', 'Rosters'], ['/templates/', 'Templates'], ...(me.user!.role === 'super' ? [['/team/', 'Team']] : [])];

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      onMe(await api<Me>('POST', 'password', Object.fromEntries(new FormData(event.currentTarget))));
      setAccount(false);
      toast('Password changed');
    } catch (e) {
      setError(message(e));
    }
  }
  async function leave() {
    try { onMe(await api<Me>('POST', 'logout')); } catch (e) { setError(message(e)); }
  }

  return (
    <header className="topbar">
      <Cloth pattern={0} className="cloth" />
      <nav aria-label="Main">{links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path.replace(/\/?$/, '/') === href ? 'page' : undefined}>{label}</Link>
      ))}</nav>
      <button className="who" onClick={() => { setError(''); setAccount(true); }} aria-label={`${me.user!.name}, account`}>{me.user!.name.slice(0, 1).toUpperCase()}</button>
      {account && (
        <Dialog title={me.user!.name} onClose={() => setAccount(false)}>
          <form onSubmit={change}>
            <input type="hidden" name="username" autoComplete="username" value={me.user!.login} readOnly />
            <Field label="Current password"><input name="current" type="password" autoComplete="current-password" required /></Field>
            <Field label="New password"><input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required /></Field>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions"><button type="button" className="btn quiet" onClick={leave}>Sign out</button><button className="btn">Change password</button></div>
          </form>
        </Dialog>
      )}
    </header>
  );
}

function Entrance({ setup, onDone }: { setup: boolean; onDone: (me: Me) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const today = new Date();

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone(await api<Me>('POST', setup ? 'setup' : 'login', Object.fromEntries(new FormData(event.currentTarget))));
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return (
    <main className="entrance">
      <Cloth pattern={0} className="cloth" />
      <div className="hymnboard">
        <p>{WEEKDAYS[today.getDay()]}</p>
        <div className="rail"><Tiles value={String(today.getDate()).padStart(2, '0')} /></div>
        <p>{MONTHS[today.getMonth()]}</p>
        <div className="rail"><Tiles value={String(today.getFullYear())} /></div>
      </div>
      <form onSubmit={enter} className="doorway">
        <h1>{setup ? 'Create the super admin' : 'Church Roster'}</h1>
        {setup && <>
          <Field label="Setup code" hint="It is in setup-code.txt, in the app’s data folder on your server."><input name="code" autoComplete="off" autoCapitalize="characters" required /></Field>
          <Field label="Your name"><input name="name" autoComplete="name" maxLength={80} required /></Field>
        </>}
        <Field label="Username"><input name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required /></Field>
        <Field label="Password" hint={setup ? 'At least 10 characters.' : undefined}><input name="password" type="password" autoComplete={setup ? 'new-password' : 'current-password'} minLength={setup ? 10 : undefined} maxLength={72} required /></Field>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn wide" disabled={busy}>{busy ? 'One moment…' : setup ? 'Create super admin' : 'Sign in'}</button>
      </form>
    </main>
  );
}
