import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const LABEL = {
  UNDERAGE: 'May be under 18', SEXUAL: 'Sexual content', THREAT: 'Threat or violence',
  HARASSMENT: 'Harassment or hate', SCAM: 'Scam or spam', OTHER: 'Something else',
};

export default function Admin() {
  const [rows, setRows] = useState(null);
  const [appeals, setAppeals] = useState([]);
  const [flagged, setFlagged] = useState([]);
  const [totals, setTotals] = useState(null);
  const [error, setError] = useState('');
  const [shown, setShown] = useState({});

  const load = useCallback(async () => {
    try {
      const [r, t, a, f] = await Promise.all(['reports', 'totals', 'appeals', 'flagged'].map((x) => api('GET', `/api/admin/${x}`)));
      setRows(r);
      setTotals(t);
      setAppeals(a);
      setFlagged(f);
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
    const question = { BAN: `Ban ${row.reportedName} for good?`, SUSPEND: `Pause ${row.reportedName} for 3 days?`, CLEAR: `Close everything open about ${row.reportedName} and take no action?` }[action];
    if (!window.confirm(question)) return;
    try {
      await api('POST', `/api/admin/users/${row.reportedId}/action`, { action });
    } catch (e) { setError(e.message); }
    load();
  }

  async function decide(appeal, accept) {
    if (!window.confirm(accept ? `Let ${appeal.name} back in?` : `Keep the decision about ${appeal.name}?`)) return;
    try {
      await api('POST', `/api/admin/appeals/${appeal.id}`, { accept });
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
          <div><dt>Open appeals</dt><dd>{totals.appeals}</dd></div>
        </dl>
      )}
      {appeals.length > 0 && <h2>Appeals</h2>}
      <ul aria-label="Appeals">
        {appeals.map((a) => (
          <li key={a.id}>
            <p><b>{a.name}</b> ({a.status.toLowerCase()}) wrote on {new Date(a.createdAt).toLocaleString()}.
              {a.reasons && ` Reported for: ${a.reasons.split(',').map((x) => LABEL[x] ?? x).join(', ')}.`}</p>
            <blockquote>{a.message}</blockquote>
            <div className="row">
              <button className="btn small" onClick={() => decide(a, true)}>Let back in</button>
              <button className="btn small quiet" onClick={() => decide(a, false)}>Keep decision</button>
            </div>
          </li>
        ))}
      </ul>
      {flagged.length > 0 && (
        <>
          <h2>New accounts to check</h2>
          <p>These may be people returning after a ban. Families can share a device and mobile users can share a network, so don't ban on this alone.</p>
        </>
      )}
      <ul aria-label="New accounts to check">
        {flagged.map((f) => (
          <li key={f.userId}>
            <p><b>{f.name}</b> ({f.country}) joined {new Date(f.createdAt).toLocaleString()} using{' '}
              {f.flag === 'DEVICE' ? 'the same browser as' : 'the same network as'} a banned or paused account.</p>
            <div className="row">
              <button className="btn small bad" onClick={() => act({ reportedId: f.userId, reportedName: f.name }, 'BAN')}>Ban</button>
              <button className="btn small quiet" onClick={() => act({ reportedId: f.userId, reportedName: f.name }, 'CLEAR')}>Looks fine</button>
            </div>
          </li>
        ))}
      </ul>
      <h2>Reports</h2>
      {rows?.length === 0 && <p>No open reports.</p>}
      <ul aria-label="Reports">
        {rows?.map((r) => (
          <li key={r.id}>
            <h3>{LABEL[r.reason] ?? r.reason}</h3>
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
