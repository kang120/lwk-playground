# iPhone setup with OwnTracks

The private backend for your Iceland map is already running. OwnTracks' message
"URL or file configuration not allowed" means configuration imports are disabled;
it does not indicate a server failure. Manual setup leaves imports disabled.

1. Install OwnTracks from the App Store and open your Iceland map in Safari.
2. Tap **iPhone tracker**, then **Show connection settings**.
3. In OwnTracks Settings, select **HTTP** mode and enable **Authentication**.
4. Copy the URL, username, password, and complete HTTP Headers line from the map
   into the corresponding OwnTracks fields. Set Device ID to `iphone` and Tracker
   ID to `IS`. The custom HTTP header is required for this private hosted site.
5. Give OwnTracks **Always** location permission and enable **Precise Location**.
6. Select **Move** monitoring mode to record. Select **Quiet** to stop.

The password and HTTP header are available only after signing into your private
map. Keep them private. They are not embedded in the app bundle or offline cache.
The optional configuration download endpoint remains available for people who
choose file import, but importing a file is not needed for this setup.

Keep OwnTracks running in the background. Locking the screen and using other apps
are supported; force-quitting can interrupt iOS tracking. Move mode increases
battery use. For more detail, set `locatorInterval` to 30 seconds and
`locatorDisplacement` to 25 metres. Actual timing depends on iOS and GPS signal.

OwnTracks queues updates while offline and sends them when the server becomes
reachable. The backend deduplicates retries and preserves the original GPS time.
The map refreshes every 15 seconds while visible and caches paths for offline
viewing. Paths split across devices, midnight (Iceland/UTC), and GPS gaps longer
than 30 minutes. Fixes less accurate than 100 metres are not drawn.

The backend is hosted by Sites/Cloudflare under your private Site. It is not a
server running on your own hardware. Photos still stay in the browser where you
add them; the backend currently stores GPS points only.

[OwnTracks import protections](https://owntracks.org/booklet/features/security/)
[OwnTracks HTTP connection](https://owntracks.org/booklet/tech/http/)
