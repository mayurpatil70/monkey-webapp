import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdSlot from '../AdSlot.jsx';
import Icon from '../Icon.jsx';
import { ClockFace } from '../LocalTime.jsx';
import { minutesNow } from '../sky.js';
import { api } from '../api.js';
import { site } from '../site.js';
import { guides } from '../content.js';

const PLACES = [
  ['São Paulo', 'America/Sao_Paulo'], ['Los Angeles', 'America/Los_Angeles'], ['Lagos', 'Africa/Lagos'],
  ['Tokyo', 'Asia/Tokyo'], ['Istanbul', 'Europe/Istanbul'], ['Mexico City', 'America/Mexico_City'],
  ['Sydney', 'Australia/Sydney'], ['Kochi', 'Asia/Kolkata'], ['Nairobi', 'Africa/Nairobi'],
  ['Honolulu', 'Pacific/Honolulu'],
];

function offsetOf(timeZone) {
  const now = new Date();
  const there = new Date(now.toLocaleString('en-US', { timeZone }));
  const utc = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
  return Math.round((there - utc) / 60000);
}

/** The place in our list whose clock is furthest from the visitor's. */
function farthest() {
  const here = minutesNow();
  const gap = (p) => {
    const d = Math.abs(minutesNow(offsetOf(p[1])) - here);
    return Math.min(d, 1440 - d);
  };
  return PLACES.reduce((best, p) => (gap(p) > gap(best) ? p : best));
}

export default function Home() {
  const [there] = useState(farthest);
  const [online, setOnline] = useState(null);
  useEffect(() => {
    document.title = `${site.name}: video chat with someone in another time`;
    api('GET', '/api/public').then((d) => setOnline(d.online)).catch(() => {});
  }, []);

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>Meet someone whose day is your night.</h1>
          <p>
            {site.name} puts you on a video call with one person from somewhere else in the world. Talk for a
            minute or an hour, then move on.
          </p>
          <div className="row">
            <a className="btn" href="/chat">Start a video call</a>
            <Link className="btn quiet" to="/rules">Read the rules</Link>
          </div>
          <p className="small-print">
            Free. Adults 18+ only.{online >= 10 ? ` ${online} people online now.` : ''}
          </p>
        </div>
        <div className="clocks">
          <ClockFace label="where you are" utcOffset={-new Date().getTimezoneOffset()} />
          <ClockFace label={`in ${there[0]}`} utcOffset={offsetOf(there[1])} />
        </div>
      </section>

      <section className="steps">
        <h2>How a call starts</h2>
        <ol className="rows">
          <li><span className="tile blue"><Icon name="cam" /></span><div><h3>Allow your camera and mic</h3><p>Your browser asks first. You see yourself before anyone else does.</p></div></li>
          <li><span className="tile green"><Icon name="tag" /></span><div><h3>Pick a topic or a country</h3><p>We look for someone who shares it. Or leave it open to anyone.</p></div></li>
          <li><span className="tile yellow"><Icon name="chat" /></span><div><h3>Say hello, or skip</h3><p>Talk or type. Swipe up on your phone, or press Next, to meet someone new.</p></div></li>
        </ol>
      </section>

      <AdSlot place="home" />

      <section className="promise">
        <h2>Leaving is always one tap away</h2>
        <p>
          End a call, block someone or report them at any moment, even just after they leave. Reports go to a
          moderator, and an account that several people report is paused straight away. We never record calls.
        </p>
        <Link to="/safety">How we handle safety</Link>
      </section>

      <section className="guide-list">
        <h2>Better first conversations</h2>
        <ul className="rows">
          {guides.slice(0, 3).map((g) => (
            <li key={g.slug}><Link to={`/guides/${g.slug}`}><div><h3>{g.title}</h3><p>{g.summary}</p></div><Icon name="chevron" size={18} /></Link></li>
          ))}
        </ul>
      </section>
    </>
  );
}
