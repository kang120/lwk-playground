import React, { useEffect, useId, useState } from 'react';
function ConnectionField({ label, value, secret = false }) {
  const id = useId();
  const [visible, setVisible] = useState(false), [notice, setNotice] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(String(value)); setNotice('Copied'); }
    catch { setVisible(true); setNotice('Select the value and copy it manually.'); }
  };
  return <div className="connection-field">
    <label htmlFor={id}>{label}</label>
    <div className="connection-field-controls">
      <input id={id} readOnly type={secret && !visible ? 'password' : 'text'} value={String(value)} autoComplete="off" spellCheck={false} onFocus={event => event.target.select()}/>
      {secret && <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label}`} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>}
      <button type="button" aria-label={`Copy ${label}`} onClick={copy}>Copy</button>
    </div>
    <span className="connection-copy-status" role="status">{notice}</span>
  </div>;
}
export default function ManualTrackerSetup() {
  const [settings, setSettings] = useState(null), [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetch('/api/tracker/settings', { signal: controller.signal, cache: 'no-store', redirect: 'error' })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 401 ? 'Sign in again to view your connection settings.' : 'Could not load your connection settings. Please try again.');
        const value = await response.json();
        if (!controller.signal.aborted) setSettings(value);
      }).catch(error => { if (error.name !== 'AbortError') setError(error.message); });
    return () => controller.abort();
  }, [attempt]);
  if (error) return <div className="manual-connection"><p role="alert">{error}</p><button className="button record-button" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>;
  if (!settings) return <p role="status">Loading your private connection settings…</p>;
  return <section className="manual-connection" aria-label="OwnTracks manual connection settings">
    <p>In OwnTracks Settings, choose <strong>HTTP</strong> mode and turn <strong>Authentication</strong> on. Enter these values:</p>
    <ConnectionField label="URL" value={settings.url}/>
    <ConnectionField label="Username" value={settings.username}/>
    <ConnectionField label="Password" value={settings.password} secret/>
    {settings.httpHeaders && <><ConnectionField label="HTTP Headers" value={settings.httpHeaders} secret/>
    <p className="connection-help">For HTTP Headers, copy and paste the entire line, including its name and colon. This header is required to connect to your private site.</p></>}
    <ConnectionField label="Device ID" value={settings.deviceId}/>
    <ConnectionField label="Tracker ID" value={settings.tid}/>
    <details><summary>Location detail settings</summary><p>For a more detailed path, set <strong>locatorInterval</strong> to <strong>{settings.locatorInterval} seconds</strong> and <strong>locatorDisplacement</strong> to <strong>{settings.locatorDisplacement} metres</strong>. Leave payload encryption empty, remote commands off, and remote configuration off. The connection uses HTTPS.</p></details>
    <p className="connection-help">These are private credentials for your map. They are loaded only for your signed-in account and are not stored in the app’s offline cache.</p>
  </section>;
}
