import { useEffect, useState } from 'react';
import { clock, minutesNow, skyAt } from './sky.js';

/** Current minutes past midnight at a given UTC offset, kept up to date. */
export function useLocalMinutes(utcOffset) {
  const [m, setM] = useState(() => minutesNow(utcOffset));
  useEffect(() => {
    setM(minutesNow(utcOffset));
    const t = setInterval(() => setM(minutesNow(utcOffset)), 5000);
    return () => clearInterval(t);
  }, [utcOffset]);
  return m;
}

/** The band above each video: that person's sky, with the sun or moon where it would be right now. */
export default function SkyStrip({ who, place, utcOffset }) {
  const minutes = useLocalMinutes(utcOffset);
  const sky = skyAt(minutes);
  return (
    <div
      className={`sky ${sky.day ? 'day' : 'night'}`}
      style={{ background: `linear-gradient(100deg, ${sky.top}, ${sky.low})` }}
    >
      <span
        className="orb"
        aria-hidden="true"
        style={{ left: `${56 + sky.along * 16}%`, top: `${36 + (1 - Math.sin(sky.along * Math.PI)) * 44}%` }}
      />
      <strong>{who}</strong>
      <span className="where">{place}</span>
      <time>{clock(minutes)}</time>
    </div>
  );
}
