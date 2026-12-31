import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Icon from './Icon.jsx';
import Portfolio from './Portfolio.jsx';
import Exchange from './Exchange.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import './styles.css';

const TripPage = lazy(() => import('./TripPage.jsx'));
const Finance = lazy(() => import('./Finance.jsx'));

function SiteNavigation({ page }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  return <div className="site-navigation" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      trigger.current.focus();
    }
  }}>
    <button type="button" className="site-navigation-toggle" ref={trigger} aria-label="Site navigation"
      aria-expanded={open} aria-controls="site-sections" onClick={() => setOpen(!open)}>
      <Icon name="grid" size={20}/>
    </button>
    <nav id="site-sections" className="site-navigation-panel" aria-label="Site sections" hidden={!open}>
      <a className="site-tile site-tile-trip" href="#trip" aria-current={page === 'trip' ? 'page' : undefined} onClick={() => { setOpen(false); trigger.current.focus(); }}><span className="site-tile-icon"><Icon name="map" size={23}/></span><span>Trip</span></a>
      <a className="site-tile site-tile-portfolio" href="#portfolio" aria-current={page === 'portfolio' ? 'page' : undefined} onClick={() => { setOpen(false); trigger.current.focus(); }}><span className="site-tile-icon"><Icon name="document" size={23}/></span><span>Portfolio</span></a>
      <a className="site-tile site-tile-exchange" href="#exchange" aria-current={page === 'exchange' ? 'page' : undefined} onClick={() => { setOpen(false); trigger.current.focus(); }}><span className="site-tile-icon"><Icon name="exchange" size={23}/></span><span>Exchange</span></a>
      <a className="site-tile site-tile-finance" href="#finance" aria-current={page.startsWith('finance') ? 'page' : undefined} onClick={() => { setOpen(false); trigger.current.focus(); }}><span className="site-tile-icon"><Icon name="wallet" size={23}/></span><span>Finance</span></a>
    </nav>
  </div>;
}

function HeaderControls({ user }) {
  return <div className="header-controls">
    <ThemeToggle/>
    {user && <form method="post" action="/api/auth/logout">
      <button className="sign-out-button" type="submit">
        <span className="sign-out-icon"><Icon name="logout" size={16}/></span>
        Sign out
      </button>
    </form>}
  </div>;
}

function SectionPage({ navigation, controls = <HeaderControls/>, title, children }) {
  return <div className="app">
    <header className="header section-header">
      <div className="header-start">
        {navigation}
        <span className="page-title">{title}</span>
      </div>
      {controls}
    </header>
    {children}
  </div>;
}

function useSession(page) {
  const [session, setSession] = useState(null);
  useEffect(() => {
    let controller;
    let expiryTimer;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch('/api/auth/session', { signal, cache: 'no-store' });
        if (!response.ok) throw new Error('Could not check your sign-in.');
        const result = await response.json();
        if (signal.aborted) return;
        clearTimeout(expiryTimer);
        setSession(result);
        if (result.user) {
          expiryTimer = setTimeout(() => {
            setSession({ configured: result.configured, user: null });
            refresh();
          }, result.user.expiresIn * 1000);
        }
      } catch {
        if (!signal.aborted) setSession({ error: true, user: null });
      }
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      controller?.abort();
      clearTimeout(expiryTimer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [page]);
  return session;
}

function PrivateSignIn({ navigation, session, page, title }) {
  const [result] = useState(() => new URLSearchParams(window.location.search).get('auth'));
  useEffect(() => {
    document.title = title + ' | Sign in';
    const url = new URL(window.location.href);
    if (url.searchParams.has('auth')) {
      url.searchParams.delete('auth');
      window.history.replaceState(window.history.state, '', url);
    }
  }, [title]);
  const messages = {
    denied: 'This Google account does not have access to ' + title + '.',
    failed: 'Google sign-in could not be completed. Please try again.',
    restart: 'The sign-in session expired or was interrupted. Choose Continue with Google to start again.',
    unavailable: 'Google sign-in is unavailable.',
  };
  return <SectionPage navigation={navigation} title={title}>
    <main className="trip-sign-in">
      <h1>Sign in to {title}</h1>
      {!session && <p role="status">Checking your sign-in…</p>}
      {session?.error && <p role="alert">Could not check your sign-in. Refresh the page to try again.</p>}
      {session?.configured && messages[result] && <p role="alert">{messages[result]}</p>}
      {session && !session.error && !session.configured && <p>Google sign-in is unavailable.</p>}
      {session?.configured && <a className="button photo-button" href={'/api/auth/google?return=' + page}>Continue with Google</a>}
    </main>
  </SectionPage>;
}

function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const page = ['#trip', '#exchange', '#finance', '#finance-snapshots'].includes(hash) ? hash.slice(1) : 'portfolio';
  const financePage = page === 'finance' || page === 'finance-snapshots';
  const session = useSession(page);
  const navigation = <SiteNavigation page={page}/>;
  const controls = <HeaderControls user={session?.user}/>;
  if (page === 'exchange') return <SectionPage navigation={navigation} controls={controls} title="Exchange"><Exchange/></SectionPage>;
  if (page === 'portfolio') return <SectionPage navigation={navigation} controls={controls} title="Portfolio"><Portfolio/></SectionPage>;
  const title = financePage ? 'Finance' : 'Trip';
  if (!session?.user) return <PrivateSignIn key={page} navigation={navigation} session={session} page={page} title={title}/>;
  return <Suspense fallback={<SectionPage navigation={navigation} controls={controls} title={title}><main className="trip-sign-in" role="status">Loading {title}…</main></SectionPage>}>
    {financePage ? <SectionPage navigation={navigation} controls={controls} title={title}><Finance page={page}/></SectionPage>
      : <TripPage navigation={navigation} controls={controls}/>}
  </Suspense>;
}

createRoot(document.getElementById('root')).render(<App/>);
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
