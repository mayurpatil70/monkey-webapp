import { Link, Outlet } from 'react-router';
import { site } from './site.js';

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 40 40" width="28" height="28" aria-hidden="true">
        <path d="M20 2a18 18 0 0 0 0 36z" fill="#ffc933" />
        <path d="M20 2a18 18 0 0 1 0 36z" fill="#8d86e0" />
      </svg>
      {site.name}
    </span>
  );
}

/**
 * Links to /chat reload the page on purpose. Any ad code loaded on a content page is thrown away,
 * so it can never run on the video chat screen, where Google does not allow its ads.
 */
export default function Layout() {
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <Link to="/" aria-label={`${site.name} home`}><Logo /></Link>
        <nav>
          <Link className="wide" to="/guides">Guides</Link>
          <Link className="wide" to="/safety">Safety</Link>
          <Link to="/login">Log in</Link>
          <a className="btn small" href="/chat">Start</a>
        </nav>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="foot">
        <Logo />
        <nav>
          <Link to="/rules">Rules</Link>
          <Link to="/safety">Safety</Link>
          <Link to="/guides">Guides</Link>
          <Link to="/help">Help</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <a href={`mailto:${site.supportEmail}`}>Contact</a>
        </nav>
        <p>For adults 18 and over. © {new Date().getFullYear()} {site.operator}</p>
      </footer>
    </div>
  );
}
