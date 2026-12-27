import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '../api.js';
import { CallEngine } from '../call/engine.js';
import { watch } from '../call/guard.js';
import { alreadyAllowed, askForCamera, helpFor } from '../call/media.js';
import { countries, countryName } from '../countries.js';
import { Logo } from '../Layout.jsx';
import SkyStrip from '../SkyStrip.jsx';
import { site, waitingSponsor } from '../site.js';
import { CheckEmail } from './EmailLinks.jsx';
import Report from './Report.jsx';

/** Step 1: log in. Step 2: camera and mic permission. Step 3: the call screen. */
export default function Chat() {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const [stream, setStream] = useState(null);

  useEffect(() => {
    document.title = `${site.name} call`;
    api('GET', '/api/me')
      .then(setMe)
      .catch((e) => (e.status === 401 ? window.location.replace('/join') : setError(e.message)));
  }, []);

  if (error) return <Shell><section className="card"><h1>{site.name} isn't available</h1><p>{error}</p></section></Shell>;
  if (!me) return <Shell><p className="loading">Loading…</p></Shell>;
  if (me.mustConfirmEmail) return <Shell><CheckEmail email={me.email} /></Shell>;
  if (!stream) return <Shell><Permission onReady={setStream} /></Shell>;
  return <Call me={me} stream={stream} />;
}

function Shell({ children }) {
  return (
    <div className="shell">
      <header className="top"><a href="/" aria-label={`${site.name} home`}><Logo /></a><nav><a href="/account">Account</a></nav></header>
      <main>{children}</main>
    </div>
  );
}

function Permission({ onReady }) {
  const [problem, setProblem] = useState(null);
  const [asking, setAsking] = useState(false);

  const ask = useCallback(async () => {
    setAsking(true);
    setProblem(null);
    try {
      onReady(await askForCamera());
    } catch (e) {
      setProblem(helpFor[e.kind] ?? helpFor.unknown);
      setAsking(false);
    }
  }, [onReady]);

  useEffect(() => {
    let live = true;
    alreadyAllowed().then((yes) => yes && live && ask());
    return () => { live = false; };
  }, [ask]);

  return (
    <section className="card">
      <h1>Allow your camera and microphone</h1>
      <p>A video call needs both. When you continue, your browser will ask for your permission.</p>
      <ul className="ticks">
        <li>You see yourself first. Nobody sees or hears you until you start.</li>
        <li>You can turn either one off during a call.</li>
        <li>We never record your calls.</li>
      </ul>
      {problem && <div className="error" role="alert"><b>{problem.title}</b><p>{problem.text}</p></div>}
      <button className="btn" onClick={ask} disabled={asking}>
        {asking ? 'Waiting for your answer…' : problem ? 'Try again' : 'Allow camera and microphone'}
      </button>
    </section>
  );
}

function Video({ stream, videoRef, ...props }) {
  const own = useRef(null);
  const ref = videoRef ?? own;
  useEffect(() => {
    const el = ref.current;
    el.srcObject = stream;
    if (stream) el.play().catch(() => {});
  }, [stream, ref]);
  return <video ref={ref} autoPlay playsInline {...props} />;
}

function Call({ me, stream }) {
  const [engine, setEngine] = useState(null);
  useEffect(() => {
    const e = new CallEngine(stream);
    setEngine(e);
    return () => e.dispose();
  }, [stream]);
  return engine && <CallScreen me={me} engine={engine} stream={stream} />;
}

const CLOSED = {
  replaced: ['Open in another tab', 'You started a call in another tab or on another device. Only one can be active.'],
  suspended: ['Your account is paused', 'Several people reported it. A moderator will review it.'],
  banned: ['Your account is banned', 'A moderator found that the rules were broken.'],
  deleted: ['Your account was deleted', 'You have been logged out.'],
  loggedOut: ['You were logged out', 'Log in again to continue.'],
  country: ['Not available here', 'This service is not available in your country yet.'],
};

function CallScreen({ me, engine, stream }) {
  const call = useSyncExternalStore(engine.subscribe, engine.snapshot);
  const { phase, peer } = call;
  const [cam, setCam] = useState(true);
  const [mic, setMic] = useState(true);
  const [blurFirst, setBlurFirst] = useState(true);
  const [shownFor, setShownFor] = useState(null);
  const [search, setSearch] = useState({ interests: me.interests, country: '' });
  const [last, setLast] = useState(null);
  const [report, setReport] = useState(null);
  const [toast, setToast] = useState('');
  const [canFlip, setCanFlip] = useState(false);
  const remoteVideo = useRef(null);
  const running = phase !== 'idle' && phase !== 'closed';
  const blurred = blurFirst && phase === 'live' && shownFor !== peer?.matchId;
  const myOffset = -new Date().getTimezoneOffset();

  useEffect(() => { if (peer) setLast(peer); }, [peer]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (matchMedia('(pointer: coarse)').matches) {
      navigator.mediaDevices.enumerateDevices().then((d) => setCanFlip(d.filter((x) => x.kind === 'videoinput').length > 1));
    }
  }, []);

  // Keep the phone screen on during a call.
  useEffect(() => {
    if (!running || !navigator.wakeLock) return undefined;
    let lock;
    navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => lock?.release();
  }, [running]);

  // Check the other person's video for nudity, on this device only.
  useEffect(() => {
    if (phase !== 'live' || !remoteVideo.current) return undefined;
    const { matchId } = peer;
    return watch(remoteVideo.current, () => {
      api('POST', '/api/reports', { matchId, automatic: true }).catch(() => {});
      engine.drop('We ended that call because the video looked explicit. Finding someone else.');
    });
  }, [phase, peer, engine]);

  function toggle(kind) {
    const [on, set] = kind === 'video' ? [cam, setCam] : [mic, setMic];
    engine.setTrack(kind, !on);
    set(!on);
  }

  function openReport() {
    const about = peer ?? last;
    const v = remoteVideo.current;
    let picture = null;
    if (peer && v?.videoWidth) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = Math.round((480 * v.videoHeight) / v.videoWidth);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      picture = c.toDataURL('image/jpeg', 0.7);
    }
    setReport({ about, picture });
  }

  async function block() {
    try {
      await api('POST', '/api/blocks', { matchId: peer.matchId });
      engine.drop(`${peer.name} is blocked. You won't meet again.`);
    } catch (e) { setToast(e.message); }
  }

  if (phase === 'closed') {
    const [title, text] = CLOSED[call.closedReason] ?? CLOSED.loggedOut;
    return <Shell><section className="card"><h1>{title}</h1><p>{text}</p>{call.closedReason === 'replaced'
      ? <button className="btn" onClick={() => window.location.reload()}>Use it here</button>
      : ['suspended', 'banned'].includes(call.closedReason)
        ? <a className="btn" href="/appeal">Send an appeal</a>
        : <a className="btn" href="/login">Go to log in</a>}</section></Shell>;
  }

  return (
    <div className={`stage ${running ? 'running' : 'setup'}`}>
      <header className="stage-top">
        <a href="/" aria-label={`${site.name} home`}><Logo /></a>
        <span className="status" role="status">{call.notice || toast}</span>
        <a href="/account">Account</a>
      </header>

      <div className="tiles">
        <section className="tile them" aria-label="The other person">
          {peer
            ? <SkyStrip who={peer.name} place={countryName(peer.country)} utcOffset={peer.utcOffset} />
            : <div className="sky empty" />}
          <div className="view">
            {peer && <Video key={peer.matchId} stream={call.remote} videoRef={remoteVideo} className={blurred ? 'blurred' : ''} />}
            {blurred && (
              <button className="reveal" onClick={() => setShownFor(peer.matchId)}>
                <b>Meet {peer.name}</b>
                <span>{peer.shared.length ? `You both like ${peer.shared.join(' and ')}.` : 'You can hear each other already.'}</span>
                <span className="btn small">Show video</span>
              </button>
            )}
            {phase === 'connecting' && <p className="center">Connecting to {peer.name}…</p>}
            {phase === 'left' && <p className="center">{call.notice ? '' : `${last?.name ?? 'They'} left. `}Finding someone else…</p>}
            {phase === 'waiting' && <Waiting online={call.online} search={search} />}
            {phase === 'idle' && (
              <Setup search={search} setSearch={setSearch} blurFirst={blurFirst} setBlurFirst={setBlurFirst}
                ready={call.linked} onStart={() => engine.start(search)} />
            )}
          </div>
        </section>

        <section className="tile you" aria-label="You">
          <SkyStrip who="You" place={countryName(me.country)} utcOffset={myOffset} />
          <div className="view">
            <Video stream={stream} muted className="mirror" />
            {!cam && <p className="center">Your camera is off</p>}
          </div>
        </section>
      </div>

      {running && <TextChat key={peer?.matchId ?? 'none'} engine={engine} messages={call.messages} peer={peer} />}

      <div className="controls">
        <button onClick={() => toggle('audio')} aria-pressed={!mic}><Icon name={mic ? 'mic' : 'micOff'} />{mic ? 'Mute' : 'Unmute'}</button>
        <button onClick={() => toggle('video')} aria-pressed={!cam}><Icon name={cam ? 'cam' : 'camOff'} />{cam ? 'Camera off' : 'Camera on'}</button>
        {canFlip && <button onClick={() => engine.flipCamera().catch(() => setToast("The other camera didn't start."))}><Icon name="flip" />Flip</button>}
        {running && <button className="next" onClick={() => engine.next()}><Icon name="next" />Next</button>}
        {running && <button onClick={() => engine.stop()}><Icon name="stop" />Stop</button>}
        {peer && <button onClick={block}><Icon name="block" />Block</button>}
        {(peer || last) && <button className="alarm" onClick={openReport}><Icon name="flag" />Report</button>}
      </div>

      {report && (
        <Report {...report} onClose={() => setReport(null)} onSent={() => {
          const live = report.about.matchId === engine.snapshot().peer?.matchId;
          setReport(null);
          setLast(null);
          if (live) engine.drop('Report sent. You won’t meet again. Finding someone else.');
          else setToast('Report sent. You won’t meet again.');
        }} />
      )}
    </div>
  );
}

function Setup({ search, setSearch, blurFirst, setBlurFirst, ready, onStart }) {
  const [text, setText] = useState(search.interests.join(', '));
  const interests = text.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 5);
  return (
    <form className="setup-form" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
      <h1>Who would you like to meet?</h1>
      <label>Topics<input value={text} maxLength={130} placeholder="music, cricket, cooking"
        onChange={(e) => { setText(e.target.value); setSearch({ ...search, interests: e.target.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 5) }); }} />
        <small>{interests.length ? 'We try these first, then anyone.' : 'Leave empty to meet anyone.'}</small></label>
      <label>Country<select value={search.country} onChange={(e) => setSearch({ ...search, country: e.target.value })}>
        <option value="">Anywhere</option>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={blurFirst} onChange={(e) => setBlurFirst(e.target.checked)} /><span>Blur new people until I choose to look</span></label>
      <button className="btn" disabled={!ready}>{ready ? 'Start' : 'Connecting…'}</button>
    </form>
  );
}

function Waiting({ online, search }) {
  return (
    <div className="center">
      <span className="dawn" aria-hidden="true" />
      <p>Looking for someone{search.country ? ` in ${countryName(search.country)}` : ''}…</p>
      {online === 1 && <p className="dim">You're the only one online right now. Keep this open and we'll connect you when someone arrives.</p>}
      {waitingSponsor && (
        <a className="sponsor" href={waitingSponsor.url} target="_blank" rel="sponsored noopener noreferrer">
          <small>Sponsor</small><b>{waitingSponsor.name}</b><span>{waitingSponsor.line}</span>
        </a>
      )}
    </div>
  );
}

function TextChat({ engine, messages, peer }) {
  const [text, setText] = useState('');
  const list = useRef(null);
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [messages]);
  return (
    <section className="text-chat" aria-label="Text chat">
      <ol ref={list} aria-live="polite">
        {messages.map((m) => <li key={m.id} className={m.from}><span className="sr">{m.from === 'me' ? 'You' : peer?.name}: </span>{m.text}</li>)}
      </ol>
      <form onSubmit={(e) => { e.preventDefault(); engine.say(text); setText(''); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} disabled={!peer}
          placeholder={peer ? `Write to ${peer.name}` : 'Chat opens when you meet someone'} aria-label="Message" autoComplete="off" />
        <button disabled={!peer || !text.trim()}>Send</button>
      </form>
    </section>
  );
}

const PATHS = {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  micOff: 'M9 9v3a3 3 0 0 0 5 2.2M15 11V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.6 2.8M12 18v3M4 4l16 16',
  cam: 'M4 7h10a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM15 11l6-3v8l-6-3',
  camOff: 'M9 7h5a1 1 0 0 1 1 1v5M15 16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1M15 11l6-3v8M4 4l16 16',
  flip: 'M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4',
  next: 'M5 5l8 7-8 7zM13 5l8 7-8 7z',
  stop: 'M6 6h12v12H6z',
  block: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12',
  flag: 'M5 21V4M5 4h13l-3 4 3 4H5',
};
function Icon({ name }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
