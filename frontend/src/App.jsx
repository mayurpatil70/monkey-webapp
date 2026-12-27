import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import Layout from './Layout.jsx';
import Home from './pages/Home.jsx';
import Join from './pages/Join.jsx';
import Login from './pages/Login.jsx';
import { Appeal, Forgot, Reset, Verify } from './pages/EmailLinks.jsx';
import Page from './pages/Page.jsx';
import { Guide, Guides } from './pages/Guides.jsx';

const Chat = lazy(() => import('./pages/Chat.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));

export default function App() {
  const { pathname } = useLocation();
  // The braces matter: newer Chrome returns a value from scrollTo, and React would treat it as a clean-up function.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Suspense fallback={<p className="loading">Loading…</p>}>
      <Routes>
        <Route path="/chat" element={<Chat />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/join" element={<Join />} />
          <Route path="/login" element={<Login />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/forgot" element={<Forgot />} />
          <Route path="/reset" element={<Reset />} />
          <Route path="/appeal" element={<Appeal />} />
          <Route path="/account" element={<Account />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/guides" element={<Guides />} />
          <Route path="/guides/:slug" element={<Guide />} />
          <Route path="/:page" element={<Page />} />
          <Route path="*" element={<Page />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
