import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { site } from '../site.js';

export default function Login() {
  const [error, setError] = useState('');
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = `Log in to ${site.name}`; }, []);

  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('POST', '/api/auth/login', { email: f.get('email'), password: f.get('password') });
      window.location.href = '/chat';
    } catch (err) {
      setBusy(false);
      setError(err.message);
      setRefused(err.status === 403);
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      <h1>Log in</h1>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
      {error && <p className="error" role="alert">{error}{refused && <> <Link to="/appeal">Send an appeal</Link></>}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      <p>New here? <Link to="/join">Create an account</Link></p>
      <p><Link to="/forgot">Forgot your password?</Link></p>
    </form>
  );
}
