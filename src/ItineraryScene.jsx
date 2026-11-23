import React, { useState } from 'react';
import { safeItineraryLink } from './itinerary.js';

export function ItineraryScene({ scene, compact = false }) {
  const [failed, setFailed] = useState(false);
  if (!scene || failed) return null;
  return <figure className={compact ? 'itinerary-scene-thumb' : 'itinerary-day-scene'}>
    <img src={scene.src} alt={scene.alt} loading={compact ? 'lazy' : 'eager'} decoding="async" width={compact ? 176 : 640} height={compact ? 132 : 320} onError={() => setFailed(true)}/>
    {!compact && <figcaption>{scene.caption}</figcaption>}
  </figure>;
}

export function ItineraryPhotoCredits({ scenes }) {
  const unique = [...new Map(scenes.filter(Boolean).map(scene => [scene.sourceUrl, scene])).values()];
  if (!unique.length) return null;
  return <details className="itinerary-photo-credits">
    <summary>Photo credits</summary>
    <p>Reference photos. Appearance varies by season and weather.</p>
    <ul>{unique.map(scene => <li key={scene.sourceUrl}>
      <a href={safeItineraryLink(scene.sourceUrl)} target="_blank" rel="noopener noreferrer">{scene.title || scene.caption}</a>
      <span>{scene.author}</span>
      <a href={safeItineraryLink(scene.licenseUrl)} target="_blank" rel="noopener noreferrer">{scene.license}</a>
    </li>)}</ul>
  </details>;
}
