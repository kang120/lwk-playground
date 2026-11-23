# Iceland Map

One map with Iceland / Singapore / All locations navigation, iPhone tracker setup, Add photo, and Backup.

- OwnTracks on iPhone records GPS in the background and posts it to our backend.
- The map automatically loads the backend path and caches it for offline viewing.
- Country buttons focus the map, restrict pan and zoom, and filter visible paths and pins.
- All locations removes country limits and fits every route and photo pin worldwide.
  Keep background syncing from repeatedly resetting the map camera.
- OpenFreeMap vector styles use MapLibre; keep attribution visible and avoid color filters.
- Last location sync is the backend receipt time, never the page refresh time.
- Today's plan opens one simple daily itinerary from the workbook's original
  Planning worksheet, using Iceland dates. Keep Previous/Next, day selection,
  notes and existing map links; preserve KIV items and avoid inventing activities.
- Add photos supports multiple library files at once, saved atomically on one
  current-location pin. Photo pins display originals on the current device.
- Add media also supports MP4, MOV, WebM and M4V videos (250 MB per file), with
  inline playback, original download/delete and portable video-inclusive backups.
  Preserve image-only backups and existing IndexedDB/pin IDs.
- Itinerary photos show actual named locations; label area-only reference images
  and preserve creator/source/licence attribution in the compact Photo credits view.
- Backup exports backend locations and device-local original photos in one ZIP.
- Import merges historical locations and photos on this device without replacing existing data.
- Keep imported route points separate from live tracker cursors; exports combine both.
- Photo viewers use the screen outside the map and never trigger map auto-panning.
- After adding a photo, open its viewer automatically. Save to Photos on iPhone
  uses the share sheet and requires Save Image confirmation; never claim silent
  Photos library saving. Preserve original bytes, download and local deletion.

Keep the Site owner-private. Keep GPS coordinates and tracker secrets out of logs,
client source, and public files. The main screen must remain a simple map.
Use the shared light/dark color tokens for all controls and map overlays; keep
photo colors intact and preserve the user's saved appearance preference.

See docs/iphone-setup.md for the user's one-time iPhone setup.
