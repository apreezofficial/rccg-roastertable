'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/App';
import { Confirm, FitSheet, nextMonth } from '@/components/ui';
import { api, message, type Template } from '@/lib/api';
import { fromTemplate } from '@/lib/roster';

export default function Templates() {
  const { isSuper, toast } = useApp();
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Template | null>(null);
  const { year, month } = nextMonth();

  const load = useCallback(() => api<{ templates: Template[] }>('GET', 'templates').then((r) => { setTemplates(r.templates); setError(''); }, (e) => setError(message(e))), []);
  useEffect(() => { void load(); }, [load]);
  const attempt = (work: () => Promise<unknown>) => work().catch((e) => toast(message(e)));

  return (
    <main className="page">
      <h1>Templates</h1>
      {error && <p className="error" role="alert">{error} <button className="link" onClick={load}>Try again</button></p>}
      <div className="gallery">{templates.map((t) => {
        const preview = <FitSheet doc={fromTemplate(t.doc, year, month)} />;
        return (
          <article key={t.id} className="frame">
            {isSuper ? <Link href={`/template/?id=${t.id}`} aria-label={`Edit ${t.name}`}>{preview}</Link> : preview}
            <div className="frame-foot">
              <h2>{t.name}{t.isDefault && <em>Default</em>}</h2>
              {isSuper && <div>
                {!t.isDefault && <button className="link" onClick={() => attempt(async () => { await api('POST', `templates/${t.id}/default`); await load(); toast(`${t.name} is now the default`); })}>Make default</button>}
                <button className="link" onClick={() => attempt(async () => { const made = await api<Template>('POST', 'templates', { name: `${t.name} copy`.slice(0, 80), doc: t.doc }); router.push(`/template/?id=${made.id}`); })}>Duplicate</button>
                {!t.isDefault && <button className="link" onClick={() => setRemoving(t)}>Delete</button>}
              </div>}
            </div>
          </article>
        );
      })}</div>
      {removing && <Confirm title={`Delete ${removing.name}?`} text="Rosters already made with it will stay as they are." action="Delete template" onClose={() => setRemoving(null)} onYes={async () => { await api('DELETE', `templates/${removing.id}`); await load(); }} />}
    </main>
  );
}
