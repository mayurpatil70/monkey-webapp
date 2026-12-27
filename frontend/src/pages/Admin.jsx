import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const LABEL = {
  UNDERAGE: 'May be under 18', SEXUAL: 'Sexual content', THREAT: 'Threat or violence',
  HARASSMENT: 'Harassment or hate', SCAM: 'Scam or spam', OTHER: 'Something else',
};

export default function Admin() {
  const [rows, setRows] = useState(null);
  const [totals, setTotals] = useState(null);
  const [error, setError] = useState('');
  const [shown, setShown] = useState({});

  const load = useCallback(async () => {
    try {
      const [r, t] = await Promise.all([api('GET', '/api/admin/reports'), api('GET', '/api/admin/totals')]);
      setRows(r);
      setTotals(t);
      setError('');
    } catch (e) {
      if (e.status === 401) window.location.href = '/login';
      else setError(e.message);
    }
  }, []);
  useEffect(() => {
    document.title = 'Moderation';
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(row, action) {
    const question = { BAN: `Ban ${row.reportedName} for good?`, SUSPEND: `Pause ${row.reportedName} for 3 days?`, CLEAR: `Close every open report about ${row.reportedName} and take no action?` }[action];
    if (!window.confirm(question)) return;
    try {
      await api('POST', `/api/admin/users/${row.reportedId}/action`, { action });
    } catch (e) { setError(e.message); }
    load();
  }

  return (
    <section className="admin">
      <h1>Moderation</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {totals && (
        <dl>
          <div><dt>Online now</dt><dd>{totals.online}</dd></div>
          <div><dt>Active accounts</dt><dd>{totals.users}</dd></div>
          <div><dt>Joined, last 24 h</dt><dd>{totals.signups}</dd></div>
          <div><dt>Calls, last 24 h</dt><dd>{totals.calls}</dd></div>
          <div><dt>Open reports</dt><dd>{totals.reports}</dd></div>
        </dl>
      )}
      {rows?.length === 0 && <p>No open reports.</p>}
      <ul>
        {rows?.map((r) => (
          <li key={r.id}>
            <h2>{LABEL[r.reason] ?? r.reason}</h2>
            <p>
              About <b>{r.reportedName}</b> ({r.reportedStatus.toLowerCase()}), {r.openAgainst} open.{' '}
              {r.source === 'AUTO' ? 'Found by the automatic video check' : 'Sent by a person'} on{' '}
              {new Date(r.createdAt).toLocaleString()}.
            </p>
            {r.details && <blockquote>{r.details}</blockquote>}
            {r.hasSnapshot && (shown[r.id]
              ? <img src={`/api/admin/reports/${r.id}/snapshot`} alt="Picture attached to the report" />
              : <button className="link" onClick={() => setShown({ ...shown, [r.id]: true })}>Show attached picture (may be upsetting)</button>)}
            <div className="row">
              <button className="btn small bad" onClick={() => act(r, 'BAN')}>Ban</button>
              <button className="btn small quiet" onClick={() => act(r, 'SUSPEND')}>Pause 3 days</button>
              <button className="btn small quiet" onClick={() => act(r, 'CLEAR')}>No action</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
