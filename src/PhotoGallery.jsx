import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { getPhoto } from './db.js';

export default function PhotoGallery({ photos, onResize, onDelete }) {
  const [index, setIndex] = useState(0), [loaded, setLoaded] = useState(null);
  const [deleting, setDeleting] = useState(false), [actionError, setActionError] = useState('');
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
  useEffect(() => { onResize(); }, [index, loaded, actionError, deleting, onResize]);
  const removePhoto = async () => {
    if (deleting || !window.confirm('Delete this photo from this pin on this device?')) return;
    setDeleting(true); setActionError('');
    try { await onDelete(entry); }
    catch (error) { setActionError(error.message || 'Could not delete this photo.'); }
    finally { setDeleting(false); }
  };
  const current = loaded?.photoId === entry.photoId ? loaded : null;
  return <div className="popup-photos photo-gallery" role="group" aria-label="Saved photos" tabIndex={0} onKeyDown={event => {
    if (!deleting && event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); setIndex(previous => Math.max(0, previous - 1)); }
    if (!deleting && event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); setIndex(previous => Math.min(photos.length - 1, previous + 1)); }
  }}>
    <div className="photo-gallery-frame" aria-busy={!current}>
      {!current ? <span role="status">Opening photo…</span> : current.error ? <span role="status">{current.error}</span>
        : <img key={current.url} src={current.url} alt={current.name} onLoad={onResize} onError={() => setLoaded(previous => ({ ...previous, error: 'Preview unavailable in this browser.' }))}/>}
    </div>
    {photos.length > 1 && <div className="photo-gallery-controls">
      <button type="button" disabled={deleting || index === 0} onClick={() => setIndex(previous => previous - 1)} aria-label="Previous photo">Previous</button>
      <span role="status" aria-live="polite" aria-atomic="true">{index + 1} of {photos.length}</span>
      <button type="button" disabled={deleting || index === photos.length - 1} onClick={() => setIndex(previous => previous + 1)} aria-label="Next photo">Next</button>
    </div>}
    <div className="photo-gallery-actions">
      {current?.url ? <a href={current.url} download={current.name.replaceAll(/[\\/]/g, '_')} aria-label="Download original photo"><Icon name="download" size={16}/>Download</a>
        : <button type="button" disabled><Icon name="download" size={16}/>Download</button>}
      <button type="button" className="delete-photo" onClick={removePhoto} disabled={deleting} aria-label="Delete photo"><Icon name="trash" size={16}/>{deleting ? 'Deleting...' : 'Delete'}</button>
    </div>
    {actionError && <p className="photo-action-error" role="alert">{actionError}</p>}
    <p><time dateTime={entry.date}>{new Date(entry.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time></p>
  </div>;
}
