import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const REASONS = [
  ['UNDERAGE', 'May be under 18'],
  ['SEXUAL', 'Nudity or sexual behaviour'],
  ['THREAT', 'Threat, violence or self-harm'],
  ['HARASSMENT', 'Harassment or hate'],
  ['SCAM', 'Scam, spam or fake video'],
  ['OTHER', 'Something else'],
];

export default function Report({ about, picture, onClose, onSent, onBlocked }) {
  const box = useRef(null);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { box.current.showModal(); }, []);
  // A picture that may show a child must never be copied, so it isn't offered for that reason.
  const canAttach = picture && reason && reason !== 'UNDERAGE';

  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('POST', '/api/reports', {
        matchId: about.matchId, automatic: false, reason, details, snapshot: canAttach && attach ? picture : null,
      });
      onSent();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function blockOnly() {
    setBusy(true);
    setError('');
    try {
      await api('POST', '/api/blocks', { matchId: about.matchId });
      onBlocked();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={box} onClose={onClose} aria-labelledby="report-title">
      <form onSubmit={send}>
        <h2 id="report-title">Report {about.name}</h2>
        <p>This ends the call, and you won't meet again.</p>
        <fieldset>
          <legend>What happened?</legend>
          {REASONS.map(([value, label]) => (
            <label key={value} className="check"><input type="radio" name="reason" value={value} required onChange={() => setReason(value)} /><span>{label}</span></label>
          ))}
        </fieldset>
        <label>Anything else we should know? (optional)<textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={2} /></label>
        {canAttach && <label className="check"><input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} /><span>Attach one picture from the call as proof. Only moderators see it.</span></label>}
        {reason === 'UNDERAGE' && <p className="note">Don't take or share a picture. If a child is in danger in India, call 1098 or 112.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn bad" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button>
          <button type="button" className="btn quiet" disabled={busy} onClick={blockOnly}>Only block</button>
          <button type="button" className="btn plain" onClick={() => box.current.close()}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
