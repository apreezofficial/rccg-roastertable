'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/App';
import { Cloth, Tiles } from '@/components/Cloth';
import { Confirm, Dialog, Field, FitSheet, MonthPicker, monthName, nextMonth } from '@/components/ui';
import { api, message, type Roster, type Template } from '@/lib/api';
import { fromTemplate, moveMonth } from '@/lib/roster';

export default function Rosters() {
  const { me, isSuper } = useApp();
  const [rosters, setRosters] = useState<Roster[] | null>(null);
  const [error, setError] = useState('');
  const [making, setMaking] = useState<{ service?: number; from?: Roster } | null>(null);
  const [removing, setRemoving] = useState<Roster | null>(null);

  const load = useCallback(() => api<{ rosters: Roster[] }>('GET', 'rosters').then((r) => { setRosters(r.rosters); setError(''); }, (e) => setError(message(e))), []);
  useEffect(() => { void load(); }, [load]);

  return (
    <main className="page">
      {error && <p className="error" role="alert">{error} <button className="link" onClick={load}>Try again</button></p>}
      {me.services.length === 0 && <p className="empty">{isSuper ? <>Add a service on the <Link href="/team/">Team</Link> page to start.</> : 'You have no service yet. Ask the super admin to add you to one.'}</p>}
      {rosters && me.services.map((service, s) => {
        const mine = rosters.filter((r) => r.serviceId === service.id);
        return (
          <section key={service.id} className="shelf">
            <h1>{service.name}</h1>
            <div className="cards">
              <button className="card new" onClick={() => setMaking({ service: service.id })}><span aria-hidden="true">+</span>New roster</button>
              {mine.map((r) => (
                <article key={r.id} className={`card tone-${s % 4}`}>
                  <Link href={`/roster/?id=${r.id}`}>
                    <Cloth pattern={s} className="cloth" />
                    <span className="rail"><Tiles value={`${String(r.doc.month).padStart(2, '0')} ${String(r.doc.year).slice(2)}`} /></span>
                    <strong>{monthName(r.doc)}</strong>
                    <small>{r.updatedBy}, {new Date(r.updatedAt * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small>
                  </Link>
                  <div className="card-actions">
                    <button className="link" onClick={() => setMaking({ service: service.id, from: r })} aria-label={`Duplicate ${monthName(r.doc)}`}>Duplicate</button>
                    <button className="link" onClick={() => setRemoving(r)} aria-label={`Delete ${monthName(r.doc)}`}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {making && <NewRoster {...making} onClose={() => setMaking(null)} />}
      {removing && <Confirm title={`Delete ${monthName(removing.doc)}?`} text="This roster will be gone for good." action="Delete roster" onClose={() => setRemoving(null)} onYes={async () => { await api('DELETE', `rosters/${removing.id}`); await load(); }} />}
    </main>
  );
}

function NewRoster({ service, from, onClose }: { service?: number; from?: Roster; onClose: () => void }) {
  const { me } = useApp();
  const router = useRouter();
  const [serviceId, setServiceId] = useState(service ?? me.services[0].id);
  const [when, setWhen] = useState(nextMonth);
  const [keep, setKeep] = useState(true);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [chosen, setChosen] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (from) return;
    api<{ templates: Template[] }>('GET', 'templates').then(({ templates: list }) => { setTemplates(list); setChosen(list.find((t) => t.isDefault)?.id ?? 0); }, (e) => setError(message(e)));
  }, [from]);

  const template = templates.find((t) => t.id === chosen);
  async function create() {
    setBusy(true);
    try {
      const doc = from ? moveMonth(from.doc, when.year, when.month, keep) : fromTemplate(template!.doc, when.year, when.month);
      const made = await api<Roster>('POST', 'rosters', { serviceId, doc });
      router.push(`/roster/?id=${made.id}`);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return (
    <Dialog title={from ? `Duplicate ${monthName(from.doc)}` : 'New roster'} onClose={onClose}>
      {me.services.length > 1 && <Field label="Service"><select value={serviceId} onChange={(e) => setServiceId(Number(e.target.value))}>{me.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
      <MonthPicker {...when} onChange={(year, month) => setWhen({ year, month })} />
      {from
        ? <label className="check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep the names</label>
        : <fieldset className="picks"><legend>Template</legend>{templates.map((t) => (
            <label key={t.id} className="pick"><input type="radio" name="template" checked={t.id === chosen} onChange={() => setChosen(t.id)} /><FitSheet doc={fromTemplate(t.doc, when.year, when.month)} /><span>{t.name}</span></label>
          ))}</fieldset>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn quiet" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || (!from && !template)} onClick={create}>{from ? 'Duplicate' : 'Create roster'}</button></div>
    </Dialog>
  );
}
