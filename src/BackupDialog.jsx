import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { getBackupData, restoreTripBackup } from './db.js';
import { combineRecordedPoints } from './import-locations.js';
import { createBackup, fetchBackupLocations, photoHash, readTripBackup } from './backup.js';

export async function exportData(onProgress) {
  const data = await getBackupData();
  const trackerPoints = await fetchBackupLocations(onProgress);
  return createBackup({ ...data, trackerPoints: combineRecordedPoints(data.importedPoints, trackerPoints) }, onProgress);
}
export default function BackupDialog({ onClose, onImported }) {
  const dialog = useRef(null), input = useRef(null), download = useRef(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(false);
  const [backup, setBackup] = useState(null);
  useEffect(() => {
    const before = document.activeElement;
    dialog.current.focus();
    return () => { before?.focus(); if (download.current) URL.revokeObjectURL(download.current); };
  }, []);
  const run = async action => {
    if (busy) return;
    setBusy(true); setError(false);
    try { await action(); }
    catch (error) { setError(true); setMessage(error.message || 'Please try again.'); }
    finally { setBusy(false); }
  };
  const exportBackup = () => run(async () => {
    setBackup(null);
    if (download.current) { URL.revokeObjectURL(download.current); download.current = null; }
    const result = await exportData(setMessage);
    download.current = URL.createObjectURL(result.blob);
    setBackup({ ...result, url: download.current });
    setMessage(`Backup ready · ${result.photos} files and ${result.locations} locations. Tap Save ZIP below.`);
  });
  const importBackup = file => {
    if (!file) return;
    run(async () => {
      const data = await readTripBackup(file, setMessage);
      setMessage('Merging memories and locations on this device...');
      const result = await restoreTripBackup(data, photoHash);
      onImported(result);
      setMessage(`${result.addedPhotos} files and ${result.addedLocations} locations added. Existing data was kept; duplicates were skipped.`);
    });
  };
  const keys = event => {
    if (event.key === 'Escape' && !busy) onClose();
    if (event.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('button:not(:disabled),a[href]')].filter(item => item.offsetParent !== null);
    if (!items.length) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === dialog.current)) { event.preventDefault(); items.at(-1).focus(); }
    else if (!event.shiftKey && (document.activeElement === items.at(-1) || document.activeElement === dialog.current)) { event.preventDefault(); items[0].focus(); }
  };
  return <div className="setup-backdrop" onClick={event => { if (!busy && event.target === event.currentTarget) onClose(); }}>
    <section className="setup-dialog backup-dialog" role="dialog" aria-modal="true" aria-labelledby="backup-title" aria-busy={busy} ref={dialog} tabIndex={-1} onKeyDown={keys}>
      <button className="setup-close" onClick={onClose} disabled={busy} aria-label="Close backup"><Icon name="close"/></button>
      <span className="dialog-symbol"><Icon name="archive" size={24}/></span>
      <h1 id="backup-title">Backup & transfer</h1>
      <div className="backup-section">
        <h2>Export your trip</h2>
        <p>Save one ZIP with all locations received by the backend, plus the original photos, videos and pins saved on this device. Internet is needed to load the full path.</p>
        <button className="button photo-button" onClick={exportBackup} disabled={busy}>Export trip backup</button>
        {backup && <a className="button record-button save-backup" href={backup.url} download={backup.name}>Save ZIP · {(backup.blob.size / 1024 / 1024).toFixed(1)} MB</a>}
        <p className="backup-help">On iPhone, save the ZIP to Files. Keep it intact to transfer memory pins.</p>
      </div>
      <div className="backup-section">
        <h2>Import & merge</h2>
        <p>Choose an exported ZIP to combine its locations, photos and videos with this device. Existing data stays saved, matching records are skipped, and memories keep their pins and dates.</p>
        <button className="button record-button" onClick={() => input.current.click()} disabled={busy}>Import trip backup</button>
        <input className="hidden-input" type="file" accept=".zip,application/zip,application/x-zip-compressed" ref={input} onChange={event => { importBackup(event.target.files[0]); event.target.value = ''; }}/>
        <p className="backup-help">Imported locations and memories are saved on this device. OwnTracks continues syncing its recorded path from the backend.</p>
      </div>
      {message && <p className={`backup-status ${error ? 'has-error' : ''}`} role={error ? 'alert' : 'status'}>{message}</p>}
      <button className="button record-button" onClick={onClose} disabled={busy}>Back to map</button>
    </section>
  </div>;
}
