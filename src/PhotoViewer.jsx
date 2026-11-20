import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import PhotoGallery from './PhotoGallery.jsx';

export default function PhotoViewer({ photos, opener, justAdded = false, onClose, onDelete }) {
  const dialog = useRef(null), title = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = opener || document.activeElement;
    dialog.current.focus({ preventScroll: true });
    const escape = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); }
    };
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('keydown', escape, true);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [opener]);
  const keys = event => {
    if (event.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('button:not(:disabled),a[href],[tabindex="0"]')].filter(item => item.offsetParent !== null);
    if (!items.length) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === dialog.current)) { event.preventDefault(); items.at(-1).focus(); }
    else if (!event.shiftKey && (document.activeElement === items.at(-1) || document.activeElement === dialog.current)) { event.preventDefault(); items[0].focus(); }
  };
  return createPortal(<div className="photo-viewer-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="photo-viewer" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={title} onKeyDown={keys}>
      <header className="photo-viewer-header">
        <h2 id={title}>{justAdded ? photos.length === 1 ? 'Photo saved to map' : 'Photos saved to map' : 'Saved photos'}</h2>
        <button type="button" className="photo-viewer-close" onClick={onClose} aria-label="Close photos"><Icon name="close" size={20}/></button>
      </header>
      <PhotoGallery photos={photos} justAdded={justAdded} onDelete={onDelete}/>
    </section>
  </div>, document.body);
}
