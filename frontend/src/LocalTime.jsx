import { useEffect, useState } from 'react';
import { clock, minutesNow, partOfDay } from './sky.js';

/** Minutes past midnight at a given UTC offset, kept up to date. */
export function useLocalMinutes(utcOffset) {
  const [m, setM] = useState(() => minutesNow(utcOffset));
  useEffect(() => {
    setM(minutesNow(utcOffset));
    const t = setInterval(() => setM(minutesNow(utcOffset)), 5000);
    return () => clearInterval(t);
  }, [utcOffset]);
  return m;
}

/** Who you are talking to: a dot showing their sky right now, their name, place and time. */
export function PersonBar({ name, place, utcOffset }) {
  const minutes = useLocalMinutes(utcOffset);
  return (
    <div className="person glass">
      <span className={`sky-dot ${partOfDay(minutes)}`} aria-hidden="true" />
      <p><strong>{name}</strong><span>{place}, <time>{clock(minutes)}</time></span></p>
    </div>
  );
}

/** A clock face that is yellow by day and deep blue-green by night. */
export function ClockFace({ label, utcOffset }) {
  const minutes = useLocalMinutes(utcOffset);
  const day = minutes >= 360 && minutes < 1110;
  return (
    <figure className={`clock ${day ? 'day' : 'night'}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="50" x2="50" y1="5" y2={i % 3 ? 9 : 14} transform={`rotate(${i * 30} 50 50)`} strokeWidth={i % 3 ? 1.4 : 2.6} />
        ))}
        <line x1="50" y1="55" x2="50" y2="27" strokeWidth="5" transform={`rotate(${minutes / 2} 50 50)`} />
        <line x1="50" y1="57" x2="50" y2="14" strokeWidth="3" transform={`rotate(${(minutes % 60) * 6} 50 50)`} />
        <circle cx="50" cy="50" r="3.6" />
      </svg>
      <figcaption><b>{clock(minutes)}</b>{label}</figcaption>
    </figure>
  );
}
