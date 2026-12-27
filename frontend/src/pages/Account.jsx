import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { countries } from '../countries.js';

export default function Account() {
  const [me, setMe] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);

  useEffect(() => {
    document.title = 'Your account';
    api('GET', '/api/me').then(setMe).catch((e) => (e.status === 401 ? (window.location.href = '/login') : setError(e.message)));
  }, []);

  const run = (job) => async (e) => {
    e.preventDefault();
    setNote('');
    setError('');
    try { await job(e.currentTarget ?? e.target); } catch (err) { setError(err.message); }
  };
  const save = run(async (form) => {
    const f = new FormData(form);
    setMe(await api('PUT', '/api/me', { displayName: f.get('name'), country: f.get('country'), interests: f.get('interests').split(',') }));
    setNote('Changes saved.');
  });
  const logout = run(async () => { await api('POST', '/api/auth/logout'); window.location.href = '/'; });
  const remove = run(async () => { await api('DELETE', '/api/me'); window.location.href = '/'; });

  if (!me) return <p className="loading">{error || 'Loading…'}</p>;
  return (
    <form className="card" onSubmit={save}>
      <h1>Your account</h1>
      <label>First name or nickname<input name="name" defaultValue={me.displayName} required minLength={2} maxLength={20} /></label>
      <label>Country<select name="country" defaultValue={me.country}>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
      <label>Things you like<input name="interests" defaultValue={me.interests.join(', ')} maxLength={130} /><small>Up to 5, with commas</small></label>
      {note && <p className="note" role="status">{note}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn">Save changes</button>
      <a className="btn quiet" href="/chat">Back to calls</a>
      {me.admin && <a className="btn quiet" href="/admin">Moderation</a>}
      <hr />
      <button type="button" className="link" onClick={logout}>Log out</button>
      {sure ? (
        <p>This logs you out everywhere and can't be undone.{' '}
          <button type="button" className="link danger" onClick={remove}>Delete my account</button>{' '}
          <button type="button" className="link" onClick={() => setSure(false)}>Keep it</button></p>
      ) : <button type="button" className="link danger" onClick={() => setSure(true)}>Delete account…</button>}
    </form>
  );
}
