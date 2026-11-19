# Iceland Map

One map with Iceland / Singapore navigation, iPhone tracker setup, Add photo, and Backup.

- OwnTracks on iPhone records GPS in the background and posts it to our backend.
- The map automatically loads the backend path and caches it for offline viewing.
- Country buttons focus the map, restrict pan and zoom, and filter visible paths and pins.
- OpenFreeMap vector styles use MapLibre; keep attribution visible and avoid color filters.
- Last location sync is the backend receipt time, never the page refresh time.
- Photo pins store and display original photos on the current device.
- Backup exports backend locations and device-local original photos in one ZIP.
- Import restores photo pins on another device, preserving dates and coordinates.

Keep the Site owner-private. Keep GPS coordinates and tracker secrets out of logs,
client source, and public files. The main screen must remain a simple map.
Use the shared light/dark color tokens for all controls and map overlays; keep
photo colors intact and preserve the user's saved appearance preference.

See docs/iphone-setup.md for the user's one-time iPhone setup.
