// Checks the stranger's video on the viewer's own device. No picture leaves the device for this.
// It runs on the receiving side, so the person breaking the rules can't switch it off.

let model;

function loadModel() {
  model ??= import('nsfwjs').then((lib) => lib.load());
  return model;
}

const EVERY_MS = 2000;
const LIMIT = 0.85;

/** Calls onFlag after two checks in a row look explicit. Returns a function that stops it. */
export function watch(video, onFlag) {
  let stopped = false;
  let hits = 0;
  let timer;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 224;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  async function check() {
    if (stopped) return;
    try {
      const net = await loadModel();
      if (stopped) return;
      if (video.videoWidth) {
        ctx.drawImage(video, 0, 0, 224, 224);
        const results = await net.classify(canvas);
        const score = results
          .filter((r) => r.className === 'Porn' || r.className === 'Hentai')
          .reduce((sum, r) => sum + r.probability, 0);
        hits = score > LIMIT ? hits + 1 : 0;
        if (hits >= 2 && !stopped) {
          stopped = true;
          onFlag();
          return;
        }
      }
    } catch (e) {
      console.warn('The video check is not available on this device', e);
      return;
    }
    timer = setTimeout(check, EVERY_MS);
  }
  check();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
