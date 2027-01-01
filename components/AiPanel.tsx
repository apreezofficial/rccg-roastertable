'use client';
import { useRef, useState } from 'react';
import { api, message } from '@/lib/api';
import { shrinkPicture } from '@/lib/export';
import type { RosterDoc, TemplateDoc } from '@/lib/roster';
import { useApp } from './App';
import { Field } from './ui';

type Doc = RosterDoc | TemplateDoc;
export type Proposal = { summary: string; doc: Doc };

export function AiPanel({ on, kind, id, doc, onProposal }: { on: boolean; kind: 'roster' | 'template'; id: number; doc: Doc; onProposal: (p: Proposal) => void }) {
  const { isSuper } = useApp();
  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  if (!on) return <p>{isSuper ? 'AI editing is off. Put your Groq key in config.php on the server to turn it on.' : 'AI editing is off. The super admin can turn it on.'}</p>;

  async function pick(picked?: File | null) {
    if (!picked) return;
    setError('');
    try { setImage(await shrinkPicture(picked)); } catch (e) { setError(message(e)); }
  }
  async function ask() {
    setBusy(true);
    setError('');
    try {
      const answer = await api<Proposal & { changed: boolean }>('POST', 'ai', { kind, id, doc, instruction: text, ...(image ? { image } : {}) });
      if (answer.changed) { onProposal(answer); setText(''); setImage(''); }
      else setError(answer.summary || 'Nothing needed changing.');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  // Typing stays locked while waiting, because the answer is based on the sheet as it was sent.
  return (
    <form onSubmit={(e) => { e.preventDefault(); void ask(); }} onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void pick(f); } }}>
      <Field label="What should change?"><textarea rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'roster' ? 'Put Ada on OH for the first two Sundays' : 'Make the weekday bar green and add a choir role'} /></Field>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {image ? <div className="shot"><img src={image} alt="Screenshot to send" /><button type="button" className="link" onClick={() => setImage('')}>Remove picture</button></div>
        : <button type="button" className="btn quiet" onClick={() => file.current?.click()}>Add a screenshot</button>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn" disabled={busy || (!text.trim() && !image)}>{busy ? 'Working on it…' : 'Ask AI'}</button></div>
      <small>Groq, an outside service, reads this sheet and your picture to do this.</small>
      {busy && <div className="hold" aria-hidden="true" />}
    </form>
  );
}
