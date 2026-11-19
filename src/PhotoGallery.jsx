import React, { useEffect, useState } from 'react';
import { getPhoto } from './db.js';

export default function PhotoGallery({ photos, onResize }) {
  const [index, setIndex] = useState(0), [loaded, setLoaded] = useState(null);
  const entry = photos[index];
  useEffect(() => {
    let active = true, url;
    setLoaded(null);
    getPhoto(entry.photoId).then(photo => {
      if (!active) return;
      if (!photo?.blob) throw new Error('This photo is unavailable on this device.');
      url = URL.createObjectURL(photo.blob);
      setLoaded({ photoId: entry.photoId, url, name: photo.name || 'Your saved photo' });
    }).catch(error => { if (active) setLoaded({ photoId: entry.photoId, error: error.message }); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [entry.photoId]);
  useEffect(() => { onResize(); }, [index, loaded, onResize]);
  const current = loaded?.photoId === entry.photoId ? loaded : null;
  return <div className="popup-photos photo-gallery" role="group" aria-label="Saved photos" tabIndex={0} onKeyDown={event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); setIndex(previous => Math.max(0, previous - 1)); }
    if (event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); setIndex(previous => Math.min(photos.length - 1, previous + 1)); }
  }}>
    <div className="photo-gallery-frame" aria-busy={!current}>
      {!current ? <span role="status">Opening photo…</span> : current.error ? <span role="status">{current.error}</span>
        : <img key={current.url} src={current.url} alt={current.name} onLoad={onResize} onError={() => setLoaded(previous => ({ ...previous, error: 'Preview unavailable in this browser.' }))}/>}
    </div>
    {photos.length > 1 && <div className="photo-gallery-controls">
      <button type="button" disabled={index === 0} onClick={() => setIndex(previous => previous - 1)} aria-label="Previous photo">Previous</button>
      <span role="status" aria-live="polite" aria-atomic="true">{index + 1} of {photos.length}</span>
      <button type="button" disabled={index === photos.length - 1} onClick={() => setIndex(previous => previous + 1)} aria-label="Next photo">Next</button>
    </div>}
    <p><time dateTime={entry.date}>{new Date(entry.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time></p>
  </div>;
}
