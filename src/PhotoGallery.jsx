import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { getPhoto } from './db.js';
import { canSharePhoto, isAppleTouchDevice, originalPhotoFile, shareOriginalPhoto } from './photo-export.js';

export default function PhotoGallery({ photos, justAdded = false, onDelete }) {
  const [index, setIndex] = useState(0), [loaded, setLoaded] = useState(null);
  const [deleting, setDeleting] = useState(false), [actionError, setActionError] = useState('');
  const [sharing, setSharing] = useState(false);
  const appleTouch = isAppleTouchDevice(), busy = deleting || sharing;
  const selectedIndex = Math.min(index, photos.length - 1);
  const entry = photos[selectedIndex];
  useEffect(() => { setIndex(previous => Math.min(previous, photos.length - 1)); }, [photos.length]);
  useEffect(() => {
    let active = true, url;
    setLoaded(null); setActionError('');
    getPhoto(entry.photoId).then(photo => {
      if (!active) return;
      if (!photo?.blob) throw new Error('This photo is unavailable on this device.');
      const file = originalPhotoFile(photo);
      url = URL.createObjectURL(file);
      setLoaded({ photoId: entry.photoId, url, name: file.name, file });
    }).catch(error => { if (active) setLoaded({ photoId: entry.photoId, error: error.message }); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [entry.photoId]);
  const removePhoto = async () => {
    if (busy || !window.confirm('Delete this photo from this pin on this device?')) return;
    setDeleting(true); setActionError('');
    try { await onDelete(entry); }
    catch (error) { setActionError(error.message || 'Could not delete this photo.'); }
    finally { setDeleting(false); }
  };
  const current = loaded?.photoId === entry.photoId ? loaded : null;
  const shareable = canSharePhoto(current?.file);
  const share = async () => {
    if (busy || !current?.file) return;
    setSharing(true); setActionError('');
    try { await shareOriginalPhoto(current.file); }
    catch (error) { setActionError(error.message); }
    finally { setSharing(false); }
  };
  return <div className="photo-gallery" role="group" aria-label="Saved photos" tabIndex={0} onKeyDown={event => {
    if (!busy && event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); setIndex(previous => Math.max(0, previous - 1)); }
    if (!busy && event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); setIndex(previous => Math.min(photos.length - 1, previous + 1)); }
  }}>
    <div className="photo-gallery-frame" aria-busy={!current}>
      {!current ? <span role="status">Opening photo…</span> : current.error ? <span role="status">{current.error}</span>
        : <img key={current.url} src={current.url} alt={current.name} onError={() => setLoaded(previous => ({ ...previous, error: 'Preview unavailable in this browser.' }))}/>}
    </div>
    {photos.length > 1 && <div className="photo-gallery-controls">
      <button type="button" disabled={busy || selectedIndex === 0} onClick={() => setIndex(previous => Math.max(0, Math.min(previous, photos.length - 1) - 1))} aria-label="Previous photo">Previous</button>
      <span role="status" aria-live="polite" aria-atomic="true">{selectedIndex + 1} of {photos.length}</span>
      <button type="button" disabled={busy || selectedIndex === photos.length - 1} onClick={() => setIndex(previous => Math.min(photos.length - 1, previous + 1))} aria-label="Next photo">Next</button>
    </div>}
    <div className="photo-gallery-actions">
      {shareable && <button type="button" className="share-photo" onClick={share} disabled={busy}><Icon name="share" size={16}/>{sharing ? 'Opening...' : appleTouch ? 'Save to Photos' : 'Share'}</button>}
      {current?.url ? <a href={current.url} download={current.name.replaceAll(/[\\/]/g, '_')} aria-label="Download original photo"><Icon name="download" size={16}/>Download</a>
        : <button type="button" disabled><Icon name="download" size={16}/>Download</button>}
      <button type="button" className="delete-photo" onClick={removePhoto} disabled={busy} aria-label="Delete photo"><Icon name="trash" size={16}/>{deleting ? 'Deleting...' : 'Delete'}</button>
    </div>
    {appleTouch ? <p className="photo-save-help">{shareable ? 'Tap Save to Photos, then choose Save Image in the share sheet.' : 'To keep a copy in Photos, touch and hold the image and choose Save to Photos.'} Saving to Photos needs your confirmation.</p>
      : justAdded && <p className="photo-save-help">Saved to this map on this device. Download a copy to keep it outside the app.</p>}
    {actionError && <p className="photo-action-error" role="alert">{actionError}</p>}
    <p><time dateTime={entry.date}>{new Date(entry.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time></p>
  </div>;
}
