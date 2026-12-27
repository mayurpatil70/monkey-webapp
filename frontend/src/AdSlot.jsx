import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT;
const SLOTS = {
  home: import.meta.env.VITE_ADSENSE_SLOT_HOME,
  guide: import.meta.env.VITE_ADSENSE_SLOT_GUIDE,
};
// Google bans its ads on video chat screens, and on pages without real content.
const ALLOWED = [/^\/$/, /^\/guides(\/|$)/];

/** Shows one Google ad, only on content pages and only once your AdSense ids are set. */
export default function AdSlot({ place }) {
  const { pathname } = useLocation();
  const slot = SLOTS[place];
  const on = Boolean(CLIENT && slot && ALLOWED.some((p) => p.test(pathname)));
  const box = useRef(null);

  useEffect(() => {
    if (!on || box.current.dataset.adsbygoogleStatus) return;
    if (!document.querySelector('script[data-ads]')) {
      const s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.dataset.ads = '1';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
      document.head.append(s);
    }
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  }, [on]);

  if (!on) return null;
  return (
    <aside className="ad" aria-label="Advertisement">
      <span>Advertisement</span>
      <ins
        ref={box}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={CLIENT}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
