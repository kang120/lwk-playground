import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { ItineraryScene, ItineraryPhotoCredits } from './ItineraryScene.jsx';
import { itineraryImages, itineraryDayImages } from './itinerary-images.js';
import { dayRouteLink, icelandDateKey, itinerary, itineraryDateLabel, itineraryDayIndex, stopMapLink, stopReferenceLinks } from './itinerary.js';

export function ItineraryLauncher() {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="button record-button itinerary-open" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="calendar" size={18}/>Itinerary</button>
    {open && <ItineraryDialog onClose={() => setOpen(false)}/>}
  </>;
}

function PlanStop({ stop, number }) {
  const map = stopMapLink(stop), links = stopReferenceLinks(stop);
  const scene = itineraryImages[stop.id];
  const facts = [['Travel note', stop.travelNote], ['Hours in plan', stop.hours], ['Suggested time', stop.suggestedTime], ['Ticket in plan', stop.ticket]].filter(([, value]) => value);
  return <li className={`itinerary-stop ${stop.kind === 'stay' ? 'itinerary-stay' : ''}`}>
    <span className="itinerary-stop-number" aria-hidden="true">{number}</span>
    <div className="itinerary-stop-content">
      <div className="itinerary-stop-meta">{stop.time && <span className="itinerary-time">{stop.time}</span>}{stop.kind === 'stay' && <span>Stay</span>}{stop.status && <span>{stop.status}</span>}</div>
      <div className="itinerary-place-heading">
        {scene && <ItineraryScene key={scene.src} scene={scene} compact/>}
        <div><h3>{stop.name}</h3>{stop.originalName && <p className="itinerary-original-name">{stop.originalName}</p>}</div>
      </div>
      {scene?.representative && <p className="itinerary-area-preview">Area preview: {scene.caption}</p>}
      {stop.activity && <p className="itinerary-activity">{stop.activity}</p>}
      {links.length > 0 && <div className="itinerary-reference-links">{links.map((url, index) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{stop.kind === 'stay' ? 'Stay details' : 'Details'}{index ? ` ${index + 1}` : ''}</a>)}</div>}
      {(facts.length > 0 || stop.notes.length > 0) && <details className="itinerary-notes">
        <summary>Plan notes</summary>
        {facts.length > 0 && <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
        {stop.notes.map((note, index) => <p key={index}>{note}</p>)}
      </details>}
    </div>
    {map && <a className="itinerary-map-link" href={map} target="_blank" rel="noopener noreferrer" aria-label={`Open ${stop.name} in Maps`}>Map</a>}
  </li>;
}

export default function ItineraryDialog({ onClose }) {
  const today = icelandDateKey();
  const [index, setIndex] = useState(() => itineraryDayIndex(today));
  const day = itinerary.days[index], todayIndex = itinerary.days.findIndex(day => day.date === today);
  const dialog = useRef(null), body = useRef(null), close = useRef(onClose), title = useId(), dayTitle = useId();
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    dialog.current.focus({ preventScroll: true });
    const escape = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); } };
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('keydown', escape, true); if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [index]);
  const keys = event => {
    if (event.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('button:not(:disabled),select,a[href],summary,[tabindex="0"]')].filter(item => item.getClientRects().length > 0);
    if (!items.length) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === dialog.current)) { event.preventDefault(); items.at(-1).focus(); }
    else if (!event.shiftKey && (document.activeElement === items.at(-1) || document.activeElement === dialog.current)) { event.preventDefault(); items[0].focus(); }
  };
  const route = dayRouteLink(day);
  return createPortal(<div className="itinerary-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="itinerary-dialog" role="dialog" aria-modal="true" aria-labelledby={title} tabIndex={-1} ref={dialog} onKeyDown={keys}>
      <header className="itinerary-header">
        <div><h1 id={title}>Iceland itinerary</h1><p>Initial plan · Iceland local time</p></div>
        <button type="button" className="photo-viewer-close" onClick={onClose} aria-label="Close itinerary"><Icon name="close" size={20}/></button>
      </header>
      <div className="itinerary-day-controls">
        <button type="button" disabled={index === 0} onClick={() => setIndex(previous => Math.max(0, previous - 1))}>Previous</button>
        <div className="itinerary-select-wrap"><select aria-label="Choose itinerary day" value={index} onChange={event => setIndex(Number(event.target.value))}>
          {itinerary.days.map((day, position) => <option key={day.number} value={position}>Day {day.number} · {itineraryDateLabel(day.date)}</option>)}
        </select><Icon name="chevron" size={16}/></div>
        <button type="button" disabled={index === itinerary.days.length - 1} onClick={() => setIndex(previous => Math.min(itinerary.days.length - 1, previous + 1))}>Next</button>
      </div>
      <div className="itinerary-day-heading">
        <div aria-live="polite" aria-atomic="true"><p><time dateTime={day.date}>{itineraryDateLabel(day.date)}</time>{day.date === today ? ' · Today' : ''}</p><h2 id={dayTitle}>Day {day.number} · {day.title}</h2></div>
        <button type="button" className="itinerary-today" disabled={todayIndex < 0 || index === todayIndex} onClick={() => setIndex(todayIndex)}>Today</button>
      </div>
      <div className="itinerary-body" ref={body} role="region" aria-labelledby={dayTitle} tabIndex={0}>
        {itineraryDayImages[day.number] && <ItineraryScene key={itineraryDayImages[day.number].src} scene={itineraryDayImages[day.number]}/>}
        {route && <a className="button record-button itinerary-route-link" href={route} target="_blank" rel="noopener noreferrer"><Icon name="map" size={17}/>Day route in Maps</a>}
        <ol className="itinerary-stops" key={day.number}>{day.stops.map((stop, position) => <PlanStop key={stop.id} stop={stop} number={position + 1}/>)}</ol>
        <ItineraryPhotoCredits scenes={[itineraryDayImages[day.number], ...day.stops.map(stop => itineraryImages[stop.id])]}/>
      </div>
    </section>
  </div>, document.body);
}
