# iPhone setup

1. Install [OwnTracks](https://apps.apple.com/sg/app/owntracks/id692424691).
2. Open your Iceland map on your iPhone. Sign in, tap **iPhone tracker**, and
   download the configuration. Open the file from Files and use **Share > OwnTracks**.
3. If OwnTracks blocks configuration files, enable configuration-file imports in
   its Settings, retry, and confirm the changes. The file contains private access
   credentials; keep it private. Import is optional: the same values can be
   entered manually, but the download avoids copying secrets.
4. Give OwnTracks **Always** location permission and turn on **Precise Location**.
5. Select **Move** monitoring mode to record your trip. Select **Quiet** to stop.

Keep OwnTracks installed and running in the background. Locking the screen and
using other apps are supported; force-quitting can interrupt iOS tracking.
Move mode increases battery use. The configuration requests a fix every 30
seconds or 25 metres; actual timing depends on iOS and signal conditions.

OwnTracks queues messages while offline. Once a successful server response is
received, the location has been stored in the backend. The map refreshes every
15 seconds while visible, and reloads cached paths without internet. GPS fixes
less accurate than 100 metres are omitted from drawn paths, while the backend
retains received records. Paths split at midnight (Iceland/UTC), across devices,
and after a GPS gap longer than 30 minutes.

Photo pins continue to be saved only in the browser where you add them. The
backend in this change stores GPS points, not photos. Clearing browser site data
removes local photos and cached paths; the server still retains GPS points.

[OwnTracks HTTP protocol](https://owntracks.org/booklet/tech/http/)
[OwnTracks iOS monitoring modes](https://owntracks.org/booklet/features/location/)
