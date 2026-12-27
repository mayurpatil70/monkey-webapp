// Turns a UTC offset into a local time, and a local time into the colour of the sky.

export function minutesNow(utcOffset = -new Date().getTimezoneOffset()) {
  const now = new Date();
  return (((now.getUTCHours() * 60 + now.getUTCMinutes() + utcOffset) % 1440) + 1440) % 1440;
}

export function clock(minutes) {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** night | dawn | day | dusk. The colours are in styles.css. */
export function partOfDay(minutes) {
  if (minutes < 330 || minutes >= 1170) return 'night';
  if (minutes < 450) return 'dawn';
  return minutes < 1050 ? 'day' : 'dusk';
}
