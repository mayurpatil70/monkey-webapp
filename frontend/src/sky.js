// The colour of the sky at a given local time. Used for the strip above each video.
const STOPS = [
  [0, '#0d1238', '#262c66'],
  [300, '#2a2f6c', '#8b5f8c'],
  [390, '#7f9ad6', '#ffbb94'],
  [540, '#7cc3f1', '#d3eefc'],
  [720, '#5fb4f0', '#c4e8ff'],
  [960, '#83c0ec', '#ffe3ad'],
  [1080, '#e79a8f', '#ffb07c'],
  [1140, '#4a3f86', '#e0705a'],
  [1230, '#1d2255', '#4a3f7c'],
  [1440, '#0d1238', '#262c66'],
];

const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const mix = (a, b, t) =>
  `rgb(${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t)).join(' ')})`;

export function skyAt(minutes) {
  const i = STOPS.findIndex(([m]) => m > minutes);
  const [m0, top0, low0] = STOPS[i - 1];
  const [m1, top1, low1] = STOPS[i];
  const t = (minutes - m0) / (m1 - m0);
  const day = minutes >= 360 && minutes < 1110;
  const along = day ? (minutes - 360) / 750 : ((minutes - 1110 + 1440) % 1440) / 690;
  return { top: mix(top0, top1, t), low: mix(low0, low1, t), day, along };
}

export function minutesNow(utcOffset = -new Date().getTimezoneOffset()) {
  const now = new Date();
  return (((now.getUTCHours() * 60 + now.getUTCMinutes() + utcOffset) % 1440) + 1440) % 1440;
}

export function clock(minutes) {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
