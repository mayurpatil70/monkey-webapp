import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';

/** The one-time token sits after the # in the emailed link. It is removed from the address bar at once. */
function useLinkToken() {
  const [token] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);
  return token;
}

/** Runs a form action and keeps track of waiting, errors and success. */
function useAction() {
  const [state, setState] = useState({ busy: false, error: '', done: false });
  async function run(job) {
    setState({ busy: true, error: '', done: false });
    try {
      await job();
      setState({ busy: false, error: '', done: true });
    } catch (e) {
      setState({ busy: false, error: e.message, done: false });
    }
  }
  return { ...state, run };
}

const Problem = ({ text }) => text && <p className="error" role="alert">{text}</p>;

export function Verify() {
  const token = useLinkToken();
  const { busy, error, done, run } = useAction();
  useEffect(() => { document.title = 'Confirm your email'; }, []);

  if (done) {
    return <section className="card"><h1>Email confirmed</h1><p>Your account is ready.</p><a className="btn" href="/chat">Start a video call</a></section>;
  }
  if (!token || error) {
    return (
      <section className="card">
        <h1>This link doesn't work</h1>
        <p>{error || 'Part of the link is missing.'} Log in to get a new one.</p>
        <a className="btn" href="/chat">Get a new link</a>
      </section>
    );
  }
  // A button, because some email apps open links by themselves to scan them.
  return (
    <section className="card">
      <h1>Confirm your email</h1>
      <p>One tap and your account is ready.</p>
      <button className="btn" disabled={busy} onClick={() => run(() => api('POST', '/api/auth/verify', { token }))}>
        {busy ? 'Confirming…' : 'Confirm my email'}
      </button>
    </section>
  );
}

export function CheckEmail({ email }) {
  const { busy, error, done, run } = useAction();
  return (
    <section className="card">
      <h1>Check your email</h1>
      <p>We sent a link to <b>{email}</b>. Open it to confirm your address, then come back here. If you can't find it, look in spam.</p>
      {done && <p className="note" role="status">A new link is on its way. Older links no longer work.</p>}
      <Problem text={error} />
      <button className="btn" onClick={() => window.location.reload()}>I've confirmed it</button>
      <button className="btn quiet" disabled={busy} onClick={() => run(() => api('POST', '/api/me/resend'))}>
        {busy ? 'Sending…' : 'Send a new link'}
      </button>
      <p>Wrong address?{' '}
        <button className="link" onClick={() => api('POST', '/api/auth/logout').catch(() => {}).then(() => { window.location.href = '/join'; })}>
          Log out and join again
        </button>
      </p>
    </section>
  );
}

export function Forgot() {
  const { busy, error, done, run } = useAction();
  useEffect(() => { document.title = 'Forgot your password'; }, []);
  if (done) {
    return <section className="card"><h1>Check your email</h1><p>If that address has an account, a link to set a new password is on its way. It works for one hour.</p><Link to="/login">Back to log in</Link></section>;
  }
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const email = new FormData(e.currentTarget).get('email');
      run(() => api('POST', '/api/auth/forgot', { email }));
    }}>
      <h1>Forgot your password?</h1>
      <p>Enter your email address and we'll send you a link to set a new one.</p>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <Problem text={error} />
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send the link'}</button>
    </form>
  );
}

export function Reset() {
  const token = useLinkToken();
  const { busy, error, done, run } = useAction();
  useEffect(() => { document.title = 'Set a new password'; }, []);
  if (done) {
    return <section className="card"><h1>Password changed</h1><p>You have been logged out on every device. Log in with your new password.</p><Link className="btn" to="/login">Log in</Link></section>;
  }
  if (!token) {
    return <section className="card"><h1>This link doesn't work</h1><p>Part of the link is missing.</p><Link className="btn" to="/forgot">Get a new link</Link></section>;
  }
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const password = new FormData(e.currentTarget).get('password');
      run(() => api('POST', '/api/auth/reset', { token, password }));
    }}>
      <h1>Set a new password</h1>
      <label>New password<input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" /><small>At least 10 characters</small></label>
      <Problem text={error} />
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      {error && <Link to="/forgot">Get a new link</Link>}
    </form>
  );
}

export function Appeal() {
  const { busy, error, done, run } = useAction();
  useEffect(() => { document.title = 'Appeal a decision'; }, []);
  if (done) {
    return <section className="card"><h1>Appeal sent</h1><p>A moderator will read it. We'll email you the decision.</p></section>;
  }
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      run(() => api('POST', '/api/auth/appeal', { email: f.get('email'), password: f.get('password'), message: f.get('message') }));
    }}>
      <h1>Appeal a decision</h1>
      <p>If your account was paused or banned and you think that is a mistake, tell us what happened. You can appeal once every 30 days.</p>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /><small>So we know the account is yours</small></label>
      <label>What happened?<textarea name="message" required minLength={20} maxLength={1000} rows={5} /></label>
      <Problem text={error} />
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send appeal'}</button>
    </form>
  );
}
