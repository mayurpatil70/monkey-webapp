import { useEffect, useRef } from 'react';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading;

function loadTurnstile() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => window.turnstile.ready(resolve);
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('blocked'));
    };
    document.head.append(s);
  });
  return loading;
}

/** Cloudflare's "are you a person" box. A token works once, so change "attempt" to get a fresh one. */
export default function BotCheck({ siteKey, attempt, onToken, onProblem }) {
  const box = useRef(null);
  useEffect(() => {
    let id;
    let gone = false;
    onToken('');
    loadTurnstile()
      .then(() => {
        if (gone) return;
        id = window.turnstile.render(box.current, {
          sitekey: siteKey,
          callback: onToken,
          'expired-callback': () => onToken(''),
        });
      })
      .catch(() => onProblem("The check that you are a person didn't load. Turn off any ad blocker for this page and reload."));
    return () => {
      gone = true;
      if (id) window.turnstile.remove(id);
    };
  }, [siteKey, attempt, onToken, onProblem]);
  return <div ref={box} className="bot-check" />;
}
