'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/App';
import { Confirm, Dialog, Field } from '@/components/ui';
import { api, message, type Team } from '@/lib/api';

type Person = Team['users'][number];
type Open = { kind: 'person'; person?: Person } | { kind: 'service'; id?: number; name?: string } | { kind: 'remove'; path: string; name: string; text: string };

export default function TeamPage() {
  const { isSuper, refresh, toast } = useApp();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Open | null>(null);
  const [formError, setFormError] = useState('');

  useEffect(() => { if (isSuper) api<Team>('GET', 'team').then(setTeam, (e) => setError(message(e))); }, [isSuper]);
  if (!isSuper) return <main className="page"><p className="empty">Only the super admin can see this page.</p></main>;

  const show = (next: Open | null) => { setFormError(''); setOpen(next); };
  async function save(method: string, path: string, body?: unknown) {
    setTeam(await api<Team>(method, path, body));
    void refresh();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      if (open?.kind === 'service') await save(open.id ? 'PUT' : 'POST', open.id ? `services/${open.id}` : 'services', { name: form.get('name') });
      if (open?.kind === 'person') {
        await save(open.person ? 'PUT' : 'POST', open.person ? `users/${open.person.id}` : 'users', {
          name: form.get('name'), login: form.get('login'), password: form.get('password'), services: form.getAll('services').map(Number),
        });
      }
      show(null);
      toast('Saved');
    } catch (e) {
      setFormError(message(e));
    }
  }

  return (
    <main className="page narrow">
      {error && <p className="error" role="alert">{error}</p>}
      {team && <>
        <section>
          <div className="section-head"><h1>Services</h1><button className="btn" onClick={() => show({ kind: 'service' })}>Add service</button></div>
          <ul className="list">{team.services.map((s) => (
            <li key={s.id}><div><strong>{s.name}</strong><small>{s.rosters === 1 ? '1 roster' : `${s.rosters} rosters`}</small></div>
              <div><button className="link" onClick={() => show({ kind: 'service', id: s.id, name: s.name })}>Rename</button>
                <button className="link" onClick={() => show({ kind: 'remove', path: `services/${s.id}`, name: s.name, text: 'Its administrators will lose access to it.' })}>Delete</button></div></li>
          ))}</ul>
        </section>
        <section>
          <div className="section-head"><h1>Administrators</h1><button className="btn" onClick={() => show({ kind: 'person' })}>Add administrator</button></div>
          <ul className="list">{team.users.map((u) => (
            <li key={u.id}><div><strong>{u.name}</strong><small>{u.login} · {u.role === 'super' ? 'Super admin' : u.services.map((id) => team.services.find((s) => s.id === id)?.name).join(', ') || 'No service yet'}</small></div>
              {u.role === 'admin' && <div><button className="link" onClick={() => show({ kind: 'person', person: u })}>Edit</button>
                <button className="link" onClick={() => show({ kind: 'remove', path: `users/${u.id}`, name: u.name, text: 'They will be signed out straight away. Their rosters stay.' })}>Remove</button></div>}</li>
          ))}</ul>
        </section>
      </>}
      {open?.kind === 'service' && (
        <Dialog title={open.id ? 'Rename service' : 'Add service'} onClose={() => show(null)}><form onSubmit={submit}>
          <Field label="Name"><input name="name" defaultValue={open.name} maxLength={80} placeholder="Youth Church" required autoFocus /></Field>
          {formError && <p className="error" role="alert">{formError}</p>}
          <div className="actions"><button className="btn">Save</button></div>
        </form></Dialog>
      )}
      {open?.kind === 'person' && team && (
        <Dialog title={open.person ? `Edit ${open.person.name}` : 'Add administrator'} onClose={() => show(null)}><form onSubmit={submit}>
          <Field label="Name"><input name="name" defaultValue={open.person?.name} maxLength={80} autoComplete="off" required /></Field>
          {!open.person && <Field label="Username"><input name="login" autoCapitalize="none" autoComplete="off" spellCheck={false} required /></Field>}
          <Field label={open.person ? 'New password' : 'Password'} hint={open.person ? 'Leave empty to keep the old one.' : 'At least 10 characters. They can change it after signing in.'}><input name="password" type="text" autoComplete="off" spellCheck={false} minLength={10} maxLength={72} required={!open.person} /></Field>
          <fieldset><legend>Services they manage</legend>{team.services.map((s) => <label key={s.id} className="check"><input type="checkbox" name="services" value={s.id} defaultChecked={open.person?.services.includes(s.id)} /> {s.name}</label>)}</fieldset>
          {formError && <p className="error" role="alert">{formError}</p>}
          <div className="actions"><button className="btn">Save</button></div>
        </form></Dialog>
      )}
      {open?.kind === 'remove' && <Confirm title={`Remove ${open.name}?`} text={open.text} action="Remove" onClose={() => show(null)} onYes={() => save('DELETE', open.path)} />}
    </main>
  );
}
