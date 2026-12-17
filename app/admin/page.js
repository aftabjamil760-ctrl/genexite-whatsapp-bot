'use client';
import { useCallback, useEffect, useState } from 'react';

async function api(url, body) {
  const res = await fetch(url, body ? { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export default function Admin() {
  const [rows, setRows] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const [q, c] = await Promise.all([api('/api/admin/qa'), api('/api/admin/contacts')]);
      setRows(q); setContacts(c);
    } catch (e) { setNotice(`Could not load: ${e.message}. Check MONGODB_URI.`); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(task, message) {
    try { await task(); setNotice(message); await load(); }
    catch (e) { setNotice(`Failed: ${e.message}`); }
  }

  async function test(e) {
    e.preventDefault();
    try { setResult(await api(`/api/admin/ask?q=${encodeURIComponent(question)}`)); }
    catch (err) { setNotice(`Failed: ${err.message}`); }
  }

  const pending = rows.filter((r) => r.status !== 'confirmed');

  return (
    <>
      <h1>Bot admin</h1>
      {notice && <p className="card" role="status">{notice}</p>}

      <h2>Test a question</h2>
      <form className="card" onSubmit={test}>
        <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. website kitne ki hai?" aria-label="Test question" />
        <p><button>Ask</button></p>
        {result && (
          <>
            <p>{result.answer}</p>
            <p className="muted">
              {result.matched ? `Matched ${result.matchedId} (${result.intent}), score ${result.score}` : 'No match, fallback used'}
              {result.heldBecauseUnconfirmed ? '. Held: confirm this answer below to send it.' : ''}
            </p>
          </>
        )}
      </form>

      <h2>Clients ({contacts.filter((c) => c.needsHuman).length} need you)</h2>
      {!contacts.length && <p className="muted">No messages yet.</p>}
      {contacts.map((c) => (
        <div className="card" key={c.waId}>
          <div className="row">
            <strong>{c.name || c.waId}</strong>
            <span>
              {c.needsHuman && <span className="tag warn">needs you</span>}{' '}
              {c.optedOut && <span className="tag warn">opted out</span>}{' '}
              {c.pausedUntil && new Date(c.pausedUntil) > new Date() && <span className="tag">bot paused</span>}
            </span>
          </div>
          <p>{c.lastText || <span className="muted">(media or voice message)</span>}</p>
          {c.lastError && <p className="muted">Send error: {c.lastError}</p>}
          <div className="row">
            <a href={`https://wa.me/${c.waId}`} target="_blank" rel="noreferrer">Open chat</a>
            <button onClick={() => run(() => api('/api/admin/contacts', { waId: c.waId }), 'Bot is active for this client again.')}>Give back to bot</button>
          </div>
        </div>
      ))}

      <h2>Answers ({pending.length} waiting for your confirmation)</h2>
      {[...pending, ...rows.filter((r) => r.status === 'confirmed')].map((r) => (
        <form
          className="card" key={r.qaId + r.status}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(() => api('/api/admin/qa', { qaId: r.qaId, answer: f.get('answer'), keywords: f.get('keywords'), status: 'confirmed' }), `${r.qaId} saved and confirmed.`);
          }}
        >
          <div className="row">
            <strong>{r.qaId} · {r.intent}</strong>
            <span className={r.status === 'confirmed' ? 'tag' : 'tag warn'}>{r.status}</span>
          </div>
          <p><textarea name="answer" rows={4} defaultValue={r.answer} aria-label="Answer" /></p>
          <p><input name="keywords" defaultValue={(r.keywords || []).join('|')} aria-label="Keywords separated by |" /></p>
          <button>Save and confirm</button>
        </form>
      ))}
    </>
  );
}
