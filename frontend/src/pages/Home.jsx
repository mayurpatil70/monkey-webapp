import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdSlot from '../AdSlot.jsx';
import { useLocalMinutes } from '../SkyStrip.jsx';
import { clock, minutesNow, skyAt } from '../sky.js';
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

function Window({ label, utcOffset }) {
  const minutes = useLocalMinutes(utcOffset);
  const sky = skyAt(minutes);
  return (
    <div
      className={`pane ${sky.day ? 'day' : 'night'}`}
      style={{ background: `linear-gradient(${sky.top}, ${sky.low})` }}
    >
      <span
        className="orb"
        style={{ left: `${12 + sky.along * 70}%`, top: `${12 + (1 - Math.sin(sky.along * Math.PI)) * 42}%` }}
      />
      <span className="hill" />
      <p>
        <b>{clock(minutes)}</b>
        {label}
      </p>
    </div>
  );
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
        <div className="panes" aria-hidden="true">
          <Window label="where you are" utcOffset={-new Date().getTimezoneOffset()} />
          <Window label={`in ${there[0]}`} utcOffset={offsetOf(there[1])} />
        </div>
      </section>

      <section className="steps">
        <h2>How a call starts</h2>
        <ol>
          <li><h3>Allow your camera and mic</h3><p>Your browser asks first. Nothing turns on until you say yes, and you see yourself before anyone else does.</p></li>
          <li><h3>Pick a topic or a country</h3><p>Add things you like and we look for someone who shares one. Or leave it open to anyone.</p></li>
          <li><h3>Say hello</h3><p>You see their first name, country and local time. New faces start blurred until you choose to look.</p></li>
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
        <ul>
          {guides.slice(0, 3).map((g) => (
            <li key={g.slug}><Link to={`/guides/${g.slug}`}><h3>{g.title}</h3><p>{g.summary}</p></Link></li>
          ))}
        </ul>
      </section>
    </>
  );
}
