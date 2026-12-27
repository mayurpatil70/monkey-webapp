import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '../api.js';
import { CallEngine } from '../call/engine.js';
import { watch } from '../call/guard.js';
import { alreadyAllowed, askForCamera, helpFor } from '../call/media.js';
import { countries, countryName } from '../countries.js';
import Icon from '../Icon.jsx';
import { Logo, ThemeToggle } from '../Layout.jsx';
import { PersonBar } from '../LocalTime.jsx';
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
      <header className="top glass"><a href="/" aria-label={`${site.name} home`}><Logo /></a><nav><ThemeToggle /><a href="/account">Account</a></nav></header>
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

/** Keeps the call screen above the on-screen keyboard on iPhones. */
function useVisibleHeight() {
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return undefined;
    const fit = () => {
      document.documentElement.style.setProperty('--visible', `${v.height}px`);
      window.scrollTo(0, 0);
    };
    fit();
    v.addEventListener('resize', fit);
    return () => {
      v.removeEventListener('resize', fit);
      document.documentElement.style.removeProperty('--visible');
    };
  }, []);
}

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
  const [showHint, setShowHint] = useState(() => matchMedia('(pointer: coarse)').matches && !seenHint());
  const swipe = useSwipeUp(() => {
    setShowHint(false);
    try { localStorage.setItem(HINT, '1'); } catch { /* storage is off */ }
    engine.next();
  });
  useVisibleHeight();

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

  function finishReport(message) {
    const live = report.about.matchId === engine.snapshot().peer?.matchId;
    setReport(null);
    setLast(null);
    if (live) engine.drop(`${message} Finding someone else.`);
    else setToast(message);
  }

  if (phase === 'closed') {
    const [title, text] = CLOSED[call.closedReason] ?? CLOSED.loggedOut;
    return <Shell><section className="card"><h1>{title}</h1><p>{text}</p>{call.closedReason === 'replaced'
      ? <button className="btn" onClick={() => window.location.reload()}>Use it here</button>
      : ['suspended', 'banned'].includes(call.closedReason)
        ? <a className="btn" href="/appeal">Send an appeal</a>
        : <a className="btn" href="/login">Go to log in</a>}</section></Shell>;
  }

  const finding = phase === 'waiting' || phase === 'left';
  return (
    <div className={`stage ${running ? 'running' : 'setup'}`}>
      <div className="screen">
        {peer && (
          <section className="them" aria-label="The other person" {...swipe}>
            <Video key={peer.matchId} stream={call.remote} videoRef={remoteVideo} className={blurred ? 'blurred' : ''} />
            {blurred && (
              <button className="reveal" onClick={() => setShownFor(peer.matchId)}>
                <b>Meet {peer.name}</b>
                <span>{peer.shared.length ? `You both like ${peer.shared.join(' and ')}.` : 'You can hear each other already.'}</span>
                <span className="btn">Show video</span>
              </button>
            )}
            {phase === 'connecting' && <p className="center">Connecting to {peer.name}…</p>}
          </section>
        )}
        <section className={`you ${peer ? 'corner' : 'full'} ${finding ? 'dimmed' : ''}`} aria-label="You">
          <Video stream={stream} muted className="mirror" />
          {!cam && <p className="cam-off">{peer ? 'Off' : 'Your camera is off'}</p>}
        </section>
        {finding && (
          <Waiting online={call.online} search={search}
            left={phase === 'left' && !call.notice ? `${last?.name ?? 'They'} left. Finding someone else…` : ''} />
        )}
      </div>

      <header className="call-top">
        {peer
          ? <PersonBar name={peer.name} place={countryName(peer.country)} utcOffset={peer.utcOffset} />
          : <a className="home glass" href="/" aria-label={`${site.name} home`}><Logo /></a>}
        <span className="grow" />
        {!running && <><span className="glass bubble"><ThemeToggle /></span><a className="glass bubble round" href="/account" aria-label="Account" title="Account"><Icon name="user" /></a></>}
        {(peer || last) && <button className="glass bubble round alarm" onClick={openReport} aria-label="Report" title={`Report or block ${(peer ?? last).name}`}><Icon name="flag" /></button>}
      </header>
      <p className="status" role="status">{(call.notice || toast) && <span className="glass">{call.notice || toast}</span>}</p>

      {phase === 'idle' && (
        <Setup search={search} setSearch={setSearch} blurFirst={blurFirst} setBlurFirst={setBlurFirst}
          ready={call.linked} onStart={() => engine.start(search)} />
      )}

      {running && <TextChat key={peer?.matchId ?? 'none'} engine={engine} messages={call.messages} peer={peer} typing={call.peerTyping} />}

      <div className="controls">
        {peer && showHint && <p className="hint">Swipe up for someone new</p>}
        <Control icon={mic ? 'mic' : 'micOff'} label={mic ? 'Mute' : 'Unmute'} pressed={!mic} onClick={() => toggle('audio')} />
        <Control icon={cam ? 'cam' : 'camOff'} label={cam ? 'Camera off' : 'Camera on'} pressed={!cam} onClick={() => toggle('video')} />
        {canFlip && <Control icon="flip" label="Flip camera" onClick={() => engine.flipCamera().catch(() => setToast("The other camera didn't start."))} />}
        {running && <Control icon="close" label="Stop" className="stop" onClick={() => engine.stop()} />}
        {running && <button className="next" onClick={() => engine.next()}>Next<Icon name="next" /></button>}
      </div>

      {report && (
        <Report {...report} onClose={() => setReport(null)}
          onSent={() => finishReport('Report sent. You won’t meet again.')}
          onBlocked={() => finishReport(`${report.about.name} is blocked. You won’t meet again.`)} />
      )}
    </div>
  );
}

function Control({ icon, label, pressed, className = '', onClick }) {
  return (
    <button className={`glass round ${className}`} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} size={24} />
    </button>
  );
}

const HINT = 'nm_swiped';
const seenHint = () => { try { return localStorage.getItem(HINT) === '1'; } catch { return true; } };

/** Swipe up on the other person's video to meet someone new. The picture follows the finger. */
function useSwipeUp(onSwipe) {
  const start = useRef(null);
  const move = (el, dy) => { el.style.translate = dy ? `0 ${dy}px` : ''; };
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchMove: (e) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      move(e.currentTarget, dy < 0 && -dy > dx ? dy : 0);
    },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const t = e.changedTouches[0];
      const dy = start.current.y - t.clientY;
      const dx = Math.abs(t.clientX - start.current.x);
      start.current = null;
      move(e.currentTarget, 0);
      if (dy > 110 && dy > dx * 2) onSwipe();
    },
    onTouchCancel: (e) => { start.current = null; move(e.currentTarget, 0); },
  };
}

function Setup({ search, setSearch, blurFirst, setBlurFirst, ready, onStart }) {
  const [text, setText] = useState(search.interests.join(', '));
  const interests = text.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 5);
  return (
    <form className="setup-form glass" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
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

function Waiting({ online, search, left }) {
  return (
    <div className="center">
      <span className="orbit" aria-hidden="true"><i /><i /></span>
      <p>{left || `Looking for someone${search.country ? ` in ${countryName(search.country)}` : ''}…`}</p>
      {online === 1 && <p className="dim">You're the only one online right now. Keep this open and we'll connect you when someone arrives.</p>}
      {waitingSponsor && (
        <a className="sponsor" href={waitingSponsor.url} target="_blank" rel="sponsored noopener noreferrer">
          <small>Sponsor</small><b>{waitingSponsor.name}</b><span>{waitingSponsor.line}</span>
        </a>
      )}
    </div>
  );
}

const time = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const STATUS = { sent: 'Sent', delivered: 'Delivered', seen: 'Seen' };

function TextChat({ engine, messages, peer, typing }) {
  const [text, setText] = useState('');
  const list = useRef(null);
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [messages, typing]);
  return (
    <section className="text-chat" aria-label="Text chat">
      <ol ref={list} aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={m.from}>
            <span className="sr">{m.from === 'me' ? 'You' : peer?.name}: </span>
            {m.text}
            <span className="meta">
              {time.format(m.at)}
              {m.from === 'me' && <span className={`tick ${m.status}`} title={STATUS[m.status]}><Icon name={m.status === 'sent' ? 'tick' : 'ticks'} size={16} /><span className="sr">{STATUS[m.status]}</span></span>}
            </span>
          </li>
        ))}
        {typing && <li className="them typing"><span className="sr">{peer?.name} is typing</span><i /><i /><i /></li>}
      </ol>
      <form onSubmit={(e) => { e.preventDefault(); engine.say(text); setText(''); }}>
        <input className="glass" value={text} maxLength={500} disabled={!peer}
          onChange={(e) => { setText(e.target.value); if (e.target.value) engine.typing(); }}
          placeholder={peer ? `Message ${peer.name}` : 'Messages open when you meet someone'} aria-label="Message" autoComplete="off" enterKeyHint="send" />
        <button className="send" disabled={!peer || !text.trim()} aria-label="Send"><Icon name="send" /></button>
      </form>
    </section>
  );
}
