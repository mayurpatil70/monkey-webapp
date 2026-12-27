import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import BotCheck from '../BotCheck.jsx';
import { countries } from '../countries.js';
import { site } from '../site.js';

const AGE_FLAG = 'nm_under_age';
const remembered = () => {
  try { return localStorage.getItem(AGE_FLAG) === '1'; } catch { return false; }
};

export default function Join() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tooYoung, setTooYoung] = useState(remembered);
  // null = still asking the server, '' = no bot check is set up
  const [botKey, setBotKey] = useState(null);
  const [botToken, setBotToken] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    document.title = `Join ${site.name}`;
    api('GET', '/api/public').then((d) => setBotKey(d.botCheckKey)).catch((e) => setError(e.message));
  }, []);

  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('POST', '/api/auth/signup', {
        email: f.get('email'), password: f.get('password'), displayName: f.get('name'),
        birthDate: f.get('born'), country: f.get('country'),
        interests: f.get('interests').split(','), acceptRules: f.get('rules') === 'on', botToken,
      });
      window.location.href = '/chat';
    } catch (err) {
      setBusy(false);
      setAttempt((n) => n + 1);
      if (err.status === 403 && /18/.test(err.message)) {
        try { localStorage.setItem(AGE_FLAG, '1'); } catch { /* private mode */ }
        setTooYoung(true);
      } else setError(err.message);
    }
  }

  if (tooYoung) {
    return (
      <section className="card">
        <h1>{site.name} is for adults</h1>
        <p>You need to be 18 or older to join. If you entered the wrong date, write to {site.supportEmail}.</p>
      </section>
    );
  }
  return (
    <form className="card" onSubmit={submit}>
      <h1>Create your account</h1>
      <p>People you meet see only your first name and country.</p>
      <label>First name or nickname<input name="name" required minLength={2} maxLength={20} autoComplete="nickname" /></label>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" /><small>At least 10 characters</small></label>
      <label>Date of birth<input name="born" type="date" required min="1900-01-01" autoComplete="bday" /><small>You must be 18 or older. This is never shown.</small></label>
      <label>Country<select name="country" required defaultValue=""><option value="" disabled>Choose</option>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
      <label>Things you like (optional)<input name="interests" maxLength={130} placeholder="music, cricket, cooking" /><small>Up to 5, with commas</small></label>
      <label className="check"><input name="rules" type="checkbox" required /><span>I'm 18 or older and I accept the <Link to="/rules" target="_blank">rules</Link>, <Link to="/terms" target="_blank">terms</Link> and <Link to="/privacy" target="_blank">privacy policy</Link>.</span></label>
      {botKey && <BotCheck siteKey={botKey} attempt={attempt} onToken={setBotToken} onProblem={setError} />}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy || botKey === null || (botKey && !botToken)}>{busy ? 'Creating account…' : 'Create account'}</button>
      <p>Already have one? <Link to="/login">Log in</Link></p>
    </form>
  );
}
