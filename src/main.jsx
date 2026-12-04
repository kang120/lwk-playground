import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import TripMap from './Map.jsx';
import Icon, { CountryFlag } from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import Portfolio from './Portfolio.jsx';
import Exchange from './Exchange.jsx';
import LastLocationSync from './LastLocationSync.jsx';
import { combineRecordedPoints } from './import-locations.js';
import { latestReceivedAt } from './location-sync.js';
import { MAP_VIEWS, initialRegion, inRegion, regionById, regionForLocation, sessionsInRegion } from './regions.js';
import ManualTrackerSetup from './ManualTrackerSetup.jsx';
import BackupDialog from './BackupDialog.jsx';
import ItineraryDialog from './ItineraryDialog.jsx';
import PhotoViewer from './PhotoViewer.jsx';
import { photosStillOnPins } from './photo-viewer.js';
import { deletePhotoFromPin, getAll, saveTrackerPoints } from './db.js';
import { savePhotoSelection } from './photo-upload.js';
import { MEDIA_ACCEPT } from './media.js';
import { fetchTrackerPage, trackerSessions } from './tracker.js';
import './styles.css';

function TrackerSetup({ onClose, count, syncError }) {
  const dialog = useRef(null);
  const [status, setStatus] = useState(null), [error, setError] = useState('');
  const [manual, setManual] = useState(false);
  useEffect(() => {
    const before = document.activeElement;
    dialog.current.focus();
    const controller = new AbortController();
    fetch('/api/tracker/status', { signal: controller.signal, cache: 'no-store', redirect: 'error' })
      .then(async response => { if (!response.ok) throw new Error('The tracker connection is unavailable. Please try again.'); setStatus(await response.json()); })
      .catch(error => { if (error.name !== 'AbortError') setError(error.message); });
    return () => { controller.abort(); before?.focus(); };
  }, []);
  const keys = event => {
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('button,a[href],summary,input')].filter(item => item.offsetParent !== null);
    if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === dialog.current)) { event.preventDefault(); items.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
  };
  return <div className="setup-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="setup-dialog" role="dialog" aria-modal="true" aria-labelledby="tracker-title" ref={dialog} tabIndex={-1} onKeyDown={keys}>
      <button className="setup-close" onClick={onClose} aria-label="Close tracker setup"><Icon name="close"/></button>
      <span className="dialog-symbol"><Icon name="phone" size={24}/></span>
      <h1 id="tracker-title">Connect your iPhone</h1>
      <p>OwnTracks records your path while your phone is locked. Your map loads the saved path automatically.</p>
      {status?.canConfigure && <><ol className="setup-steps">
        <li>Install <a href="https://apps.apple.com/sg/app/owntracks/id692424691" target="_blank" rel="noreferrer">OwnTracks</a> from the App Store.</li>
        <li>In OwnTracks Settings, choose <strong>HTTP</strong> mode and enter the connection settings below. URL and file imports can stay disabled.</li>
        <li>Allow <strong>Always</strong> location access and enable <strong>Precise Location</strong> for OwnTracks.</li>
        <li>In OwnTracks, select <strong>Move</strong> mode to record, or <strong>Quiet</strong> mode to stop.</li>
      </ol>
      <div className="manual-setup-entry"><p>Your private backend is already set up for this map.</p><button type="button" className="button record-button" disabled={!status?.configured} aria-expanded={manual} onClick={() => setManual(!manual)}>{manual ? 'Hide connection settings' : 'Show connection settings'}</button>{manual && <ManualTrackerSetup/>}</div>
      <p className="tracker-note">Leave OwnTracks running in the background; don’t swipe it away. It queues updates without internet and uploads them when the connection returns. Move mode uses extra battery.</p></>}
      <p className={`tracker-connection ${error || syncError ? 'has-error' : ''}`} role="status">
        {error || syncError || (!status ? 'Checking connection…' : !status.configured ? 'Server connection is not configured yet.' : count || status.count ? `Connected · ${Math.max(count,status.count)} locations received` : 'Ready · waiting for your first location')}
      </p>
      <button className="button photo-button" onClick={onClose}>Back to map</button>
    </section>
  </div>;
}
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
    </nav>
  </div>;
}

function TripPage() {
  const [regionId, setRegionId] = useState(() => initialRegion({ getItem: key => localStorage.getItem(key) || 'all' }));
  const [viewRequest, setViewRequest] = useState(0);
  const region = regionById(regionId);
  useEffect(() => {
    document.title = region.name + ' | My Trip';
    try { localStorage.setItem('iceland-map-region', region.id); } catch {}
  }, [region]);
  const selectRegion = id => { setRegionId(id); setViewRequest(previous => previous + 1); };
  const [legacySessions, setLegacySessions] = useState([]), [points, setPoints] = useState([]);
  const [importedPoints, setImportedPoints] = useState([]);
  const [memories, setMemories] = useState([]), [currentLocation, setCurrentLocation] = useState(null);
  const [savingPhoto, setSavingPhoto] = useState(false), [ready, setReady] = useState(false);
  const [message, setMessage] = useState(null), [setup, setSetup] = useState(false);
  const [backup, setBackup] = useState(false);
  const [showPhotoPins, setShowPhotoPins] = useState(() => { try { return localStorage.getItem('iceland-map-photo-pins') !== 'hidden'; } catch { return true; } });
  const [planOpen, setPlanOpen] = useState(false);
  const [gallery, setGallery] = useState(null);
  const selectedPhotos = useMemo(() => gallery ? photosStillOnPins(gallery.photos, memories) : [], [gallery, memories]);
  useEffect(() => { if (gallery && !selectedPhotos.length) setGallery(null); }, [gallery, selectedPhotos]);
  const [syncError, setSyncError] = useState(''), [synced, setSynced] = useState(false);
  const [lastLocationSync, setLastLocationSync] = useState(null), [syncTimeConfirmed, setSyncTimeConfirmed] = useState(false);
  const mapRef = useRef(null), fileInput = useRef(null), photoButton = useRef(null);
  const pointCache = useRef(new Map()), cursor = useRef(0);
  const sessions = useMemo(() => [...legacySessions, ...trackerSessions(combineRecordedPoints(importedPoints, points))], [legacySessions, importedPoints, points]);
  const visibleMemories = useMemo(() => memories.filter(memory => inRegion(memory.location, region)), [memories, region]);
  const visibleSessions = useMemo(() => sessionsInRegion(sessions, region), [sessions, region]);
  const visiblePointTotal = visibleSessions.reduce((total, session) => total + session.points.length, 0);
  const photoTotal = visibleMemories.reduce((total, memory) => total + (memory.photoIds?.length || 0), 0);
  const showMessage = (text, error = false) => setMessage({ text, error });
  useEffect(() => {
    let active = true, working = false;
    const controller = new AbortController();
    const sync = async () => {
      if (working || !active || document.hidden) return;
      working = true;
      try {
        let page;
        do {
          page = await fetchTrackerPage(cursor.current, controller.signal);
          // Commit each page locally before advancing its cursor so interrupted sync can safely retry.
          if (page.points.length) {
            await saveTrackerPoints(page.points);
            const receivedAt = latestReceivedAt(page.points);
            if (active) setLastLocationSync(previous => Math.max(previous || 0, receivedAt || 0) || null);
            page.points.forEach(point => pointCache.current.set(point.id, point));
            if (active) setPoints([...pointCache.current.values()]);
          }
          cursor.current = page.next;
        } while (page.hasMore && active);
        if (active) { setSyncTimeConfirmed(true); setSynced(true); setSyncError(''); }
      } catch (error) { if (active && error.name !== 'AbortError') { setSyncTimeConfirmed(false); setSyncError(navigator.onLine ? error.message : 'Offline · showing your saved path'); } }
      finally { working = false; }
    };
    Promise.all([getAll('sessions'), getAll('memories'), getAll('trackerPoints'), getAll('importedPoints')]).then(([routes, photos, storedPoints, imported]) => {
      if (!active) return;
      const cached = storedPoints.filter(point => point.device === 'iPhone 14 Pro Max');
      setLegacySessions(routes); setMemories(photos); setImportedPoints(imported);
      pointCache.current = new Map(cached.map(point => [point.id, point]));
      cursor.current = cached.reduce((maximum, point) => Math.max(maximum, point.sequence), 0);
      setPoints(cached); setLastLocationSync(latestReceivedAt(cached)); setReady(true); sync();
    }).catch(error => { if (active) showMessage(error.message, true); });
    const visible = () => { if (!document.hidden) sync(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', sync);
    const timer = setInterval(sync, 15000);
    return () => { active = false; controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', visible); window.removeEventListener('online', sync); };
  }, []);
  const attachPhotos = async files => {
    if (!files.length || savingPhoto) return;
    if (!navigator.geolocation) return showMessage('This browser does not support geolocation.', true);
    setSavingPhoto(true); showMessage('Getting your location…');
    try {
      const { memory, photos } = await savePhotoSelection(files, async () => {
        const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
          error => reject(new Error(error.code === 1 ? 'Allow location access to attach photos or videos.' : 'Could not get your location. Please try again.')),
          { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
        return { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy };
      });
      const location = memory.location;
      setMemories(previous => [...previous, memory]); setCurrentLocation(location);
      const photoRegion = regionForLocation(location);
      setRegionId(previous => previous === 'all' || !photoRegion ? 'all' : photoRegion.id);
      showMessage(photos.length === 1 ? 'Memory saved on this device.' : `${photos.length} memories saved on this device.`);
      setGallery({ photos: photos.map(photo => ({ photoId: photo.id, memoryId: memory.id, date: memory.date })), opener: photoButton.current, justAdded: true });
    } catch (error) { showMessage(error.message, true); }
    finally { setSavingPhoto(false); }
  };
  return <div className="app">
    <header className="header">
      <div className="header-start">
        <SiteNavigation page="trip"/>
        <h1 className="page-title">My Trip</h1>
      </div>
      <ThemeToggle/>
      <div className="actions">
        <button className="button record-button backup-button" aria-label="Backup and transfer" disabled={!ready || savingPhoto} onClick={() => setBackup(true)}><Icon name="archive" size={18}/><span>Backup</span></button>
        <button className="button record-button" aria-label="Connect iPhone tracker" onClick={() => setSetup(true)}><Icon name="phone" size={18}/><span>iPhone tracker</span></button>
        <button className="button photo-button" ref={photoButton} aria-label={savingPhoto ? 'Saving files' : 'Add photos or videos'} title="Photos up to 40 MB; videos up to 250 MB" disabled={!ready || savingPhoto} onClick={() => fileInput.current.click()}><Icon name="camera" size={18}/><span>{savingPhoto ? 'Saving…' : 'Add media'}</span></button>
        <input className="hidden-input" type="file" accept={MEDIA_ACCEPT} multiple ref={fileInput} onChange={event => { const files = Array.from(event.target.files || []); event.target.value=''; attachPhotos(files); }}/>
      </div>
    </header>
    <nav className="country-navigation" aria-label="Choose map view">
      <span className="navigation-label"><Icon name="map" size={18}/>Map view</span>
      <div className="country-tabs">{MAP_VIEWS.map(view => <button type="button" key={view.id} aria-pressed={view.id === region.id} onClick={() => selectRegion(view.id)}>{view.id === 'all' ? <Icon name="globe" size={16}/> : <CountryFlag country={view.id}/>}<span>{view.name}</span></button>)}</div>
      <span className="navigation-note">Routes & photo pins</span>
    </nav>
    <main className="map-area">
      <TripMap region={region} viewRequest={viewRequest} sessions={visibleSessions} memories={visibleMemories} showPhotoPins={showPhotoPins} dataReady={ready && (synced || !!syncError)} currentLocation={currentLocation} mapRef={mapRef} onOpenPhotos={setGallery} onError={text => setMessage(previous => previous || { text, error:false })}/>
      <button type="button" className="button record-button itinerary-open" aria-haspopup="dialog" aria-expanded={planOpen} onClick={() => setPlanOpen(true)}><Icon name="calendar" size={18}/>Today's plan</button>
      <button type="button" className="button record-button photo-pins-toggle" aria-pressed={showPhotoPins} onClick={() => setShowPhotoPins(previous => { const next = !previous; try { localStorage.setItem('iceland-map-photo-pins', next ? 'shown' : 'hidden'); } catch {} return next; })}><Icon name="camera" size={18}/>{showPhotoPins ? 'Hide photo pins' : 'Show photo pins'}</button>
      {!photoTotal && !visiblePointTotal && <div className="map-hint"><Icon name="pin" size={19}/><span>{points.length || importedPoints.length || legacySessions.length || memories.length ? `Your ${region.name} path and memories will appear here.` : 'Connect OwnTracks to record your path in the background.'}</span></div>}
      {message && <div className={`message ${message.error?'error':''}`} role={message.error?'alert':'status'}><span>{message.text}</span><button aria-label="Dismiss message" onClick={() => setMessage(null)}><Icon name="close" size={16}/></button></div>}
    </main>
    <footer className="footer"><span className={`record-status ${syncError ? 'has-error' : ''}`}><Icon name="route" size={16}/>{syncError || (!synced ? 'Connecting to your tracker…' : (points.length || importedPoints.length || legacySessions.length) ? `${visiblePointTotal} locations${region.id === 'all' ? ' worldwide' : ` in ${region.name}`}` : 'Waiting for OwnTracks')}</span><LastLocationSync at={lastLocationSync} confirmed={syncTimeConfirmed} error={syncError}/><span className="photo-status"><Icon name="camera" size={16}/>{photoTotal} memories{region.id === 'all' ? ' worldwide' : ` in ${region.name}`}</span></footer>
    {backup && <BackupDialog onClose={() => setBackup(false)} onImported={result => {
      setMemories(previous => [...new Map([...previous, ...result.addedMemories].map(memory => [memory.id, memory])).values()]);
      setImportedPoints(previous => [...new Map([...previous, ...result.addedPoints].map(point => [point.id, point])).values()]);
      setLegacySessions(previous => [...new Map([...previous, ...result.changedSessions].map(session => [session.id, session])).values()]);
      if (region.id === 'all') setViewRequest(previous => previous + 1);
    }}/>}
    {setup && <TrackerSetup onClose={() => setSetup(false)} count={points.length} syncError={syncError}/>}
    {planOpen && <ItineraryDialog onClose={() => setPlanOpen(false)}/>}
    {gallery && selectedPhotos.length > 0 && <PhotoViewer photos={selectedPhotos} opener={gallery.opener} justAdded={gallery.justAdded} onClose={() => setGallery(null)} onDelete={async entry => {
      setMemories(await deletePhotoFromPin(entry.memoryId, entry.photoId));
      showMessage('Memory deleted from this pin on this device.');
    }}/>}
  </div>;
}
function SectionPage({ page, title, children }) {
  return <div className="app">
    <header className="header section-header">
      <div className="header-start">
        <SiteNavigation page={page}/>
        <span className="page-title">{title}</span>
      </div>
      <ThemeToggle/>
    </header>
    {children}
  </div>;
}

function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  if (hash === '#exchange') return <SectionPage page="exchange" title="Exchange"><Exchange/></SectionPage>;
  if (hash === '#portfolio' || hash === '#resume') return <SectionPage page="portfolio" title="Portfolio"><Portfolio/></SectionPage>;
  return <TripPage/>;
}

createRoot(document.getElementById('root')).render(<App/>);
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
