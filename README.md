# Iceland Map

A simple map with **iPhone tracker**, **Add photo**, and **Backup**.

OwnTracks on iPhone records locations in the background and sends them to the
private backend. Open the map to see the path and add photo pins.
Portfolio and Exchange are public. Trip and Finance require Google sign-in.
[iPhone setup](docs/iphone-setup.md) · [Google OAuth and Cloudflare setup](docs/cloudflare-deployment.md#enable-google-sign-in-for-trip-and-finance)

## Local development (Node 22.16 or newer)

```powershell
npm.cmd install
npm.cmd run dev
```

Open `http://127.0.0.1:5173/`. To open Trip, configure the local Google OAuth client
from the deployment guide. The local server supplies a local-only tracker owner identity,
uses SQLite under `.sites-runtime/`, and creates a temporary tracker credential in
memory. It listens only on loopback and is not an iPhone-accessible production
endpoint. Local test locations never go to the hosted database.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

The build writes the web app to `dist/client/` and an asset-embedded Cloudflare
Worker to `dist/server/index.js`. No Worker dependencies are bundled. Sites
provisions the `DB` D1 binding declared in `.openai/hosting.json` and applies the
schema migrations in `drizzle/` before deploying.

## Private hosting

On Sites, the platform's authenticated owner identity authorizes tracker setup.
On Cloudflare, tracker setup uses the tracker admin password. Google sign-in
authorizes viewing Trip and reading locations. OwnTracks uploads use an
HMAC-derived HTTP Basic password and, on Sites, the platform service header.
Location uploads acknowledge only successful durable writes;
retries deduplicate. No request payloads or credentials are logged.

OwnTracks uploads and backup imports accept any finite, nonnegative accuracy in
metres, including coarse cellular fixes above 100 km. These originals remain
available in exports, but route rendering excludes accuracy above 100 metres and
breaks the line at those points. Poor precision does not produce HTTP 400 or
block subsequent uploads. Invalid coordinates, timestamps, negative/non-numeric
accuracy, and malformed JSON are still rejected.

Configure the runtime secret `OWNTRACKS_SERVICE_TOKEN` with this Site's service
access credential returned by Sites. Never put it in client source, Git, command
arguments, or a public configuration file. The authenticated configuration
download inserts the live Site URL and connection secrets for OwnTracks.

The app never caches API responses or the configuration in its service worker.
GPS paths are separately cached in IndexedDB; original photos remain device-local.

## Map sources

[OpenFreeMap](https://openfreemap.org/) vector maps, using OpenMapTiles and
[OpenStreetMap data](https://www.openstreetmap.org/copyright). MapLibre GL JS
renders Positron in light mode and Dark in dark mode through the official Leaflet
adapter. Only normal on-demand map requests are made; no bulk tile downloads.
The built-in island outline comes from
[world.geo.json / Iceland](https://github.com/johan/world.geo.json/blob/master/countries/ISL.geo.json).

## Validation limits

Node tests exercise the actual request handler and SQLite schema, including
access controls, storage failures, retries, pagination, and delayed offline
messages. A real iPhone is still needed to verify permission prompts and
background transmission. This project does not build a custom native iOS app.

Vite's development-only picomatch advisory remains recorded at
[GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf).
The development server is loopback-only; Vite is not in the hosted Worker.

## Backup and transfer

Open **Backup**, choose **Export trip backup**, then **Save ZIP**. Export
fetches all backend locations, includes any older browser routes, and adds the
original photos, videos and pins from the current device. Internet is required; an
unavailable backend fails export instead of silently using an incomplete cached
path. Locations received after export need a later backup.

The ZIP contains `locations.json`, `locations.geojson`, `iceland-backup.json`,
and `photos/` and `videos/` folders of originals. Keep the ZIP intact. On the second device,
open the same map, sign in, select **Backup**, and choose **Import trip backup**. Dates and coordinates are restored without GPS permission. Existing data is
retained: locations are merged, overlapping route points are deduplicated, and
photo attachments are appended to matching pins. Repeating an import adds no
duplicates. Imported historical routes and photos are stored on this device,
while live OwnTracks GPS continues to sync from the backend. Imports do not
write archive sequence values into the live sync cache. No credentials are
included in backups.

Each original is checked against its exported SHA-256 checksum before an atomic
storage transaction. Invalid, damaged, conflicting or incomplete backups cannot
partially add pins. Import accepts the original uncompressed ZIP format produced
by this app, not a folder re-zipped by another tool. The backup limit is 2 GB,
with limits of 40 MB per photo and 250 MB per video; device memory and free storage can impose
lower limits.

Backup tests cover original-byte round trips, full route pagination, duplicate
imports, invalid archives, existing-data conflicts, and atomic storage rollback.
Browser preview access was unavailable during this change; the actual iPhone
Save to Files and file-picker flows still need a device check.

## Photo pins

Overlapping photo markers share a numbered pin at the current zoom level. Open
it and use Previous / Next to browse every original with its saved date. Zooming
in separates nearby places while photos at identical coordinates stay together.
This changes display only; photo IDs, coordinates and backups remain unchanged.

## Daily itinerary

Tap **Today's plan** on the map to open the initial itinerary. It starts on the
current Iceland date (Atlantic/Reykjavik), with Previous, Next, a day picker and
Today for returning to the current plan. Before or after the itinerary it opens
the nearest planned day without labelling it Today.

The source is **Iceland Itinerary.xlsx**, **Planning!A10:O110**: twelve dated plans
from 20 November through 1 December 2026, within the workbook's 19 November to
2 December trip. The extracted data preserves the original stop order, times,
Chinese/English place names, KIV/optional notes, stay references and map/tour
links. It does not combine the Budget, Hotel or detailed Day tabs into this plan.
The original workbook remains local; only these plan fields are bundled.
Missing activities or times are not invented. This is the initial plan, not live
opening-hour or booking confirmation data.

The plan is bundled with the app shell for offline reference after a successful
load. Map/search and booking links open externally and may need internet. They
do not add planned points to OwnTracks history or change the map camera. Notes
expand only when needed, and each new day starts at the top of its stop list.
Browser preview remains unverified in this environment.

## Country and full-map navigation

Use Iceland or Singapore above the map to switch destinations; press the selected
country again to return to its overview. The app remembers the selection on this
device, including the All locations view. Pan and zoom limits keep the map around the selected country. Routes,
photo pins and counts show that map area; excluded route points break the line
rather than connecting separate visits. Areas use bounding boxes including the
coast and nearby islands, not exact political-border checks.

**All locations** displays every route segment and photo pin worldwide. Selecting
it clears the country pan/zoom limits and fits the complete route and photo extent
with padding; selecting it again returns to that overview. With no data, it shows
the world. A single saved place is capped at zoom 13. Initial loading and imports
refit this overview; normal background GPS updates keep the user's chosen view.
Existing session gaps and invalid-coordinate breaks are preserved.

New geotagged photos keep All locations selected when using that view. From a
country view, they switch to the matching country, or to All locations if outside
both areas. Imported photos are available under All locations and their
respective country buttons. Recording and backup still
include all locations and photos, independently of the selected view.

Singapore's offline outline is extracted from Natural Earth's 1:10m countries
([source](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_0_countries.geojson),
[public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/)). It is
a simplified outline; street map detail still needs internet.

## Appearance

The sun/moon button switches between light and dark appearance. Before an
explicit choice, the app follows the device color scheme, including changes
while open. A manual choice is remembered in local storage on that device.
Blocked local storage does not prevent switching for the current session.
The page applies its initial theme before React loads and updates browser
chrome and native control colors as well as the app.

Shared tokens cover the map frame, route overlays, offline outlines, photo pins,
popups, dialogs and connection fields. The vector basemap switches between its
dedicated light and dark styles without a color filter. Original photo colors
remain intact. MapLibre's worker is bundled and served from the same private
Site as the app; no CDN JavaScript or API key is required.

Theme preference and first-paint behavior are tested. The checked text and
control color pairs exceed 4.5:1 contrast in both themes. Browser preview access
was unavailable, so the responsive layout and map palette still need visual QA
on an actual device.

## Last location sync

The footer shows when the backend last received a new location, using the
receivedAt timestamps already returned by route pagination. It is independent
of the selected country, GPS observation time, and browser refresh time. Empty
polls do not advance it and no additional database queries are needed. Device
local time is shown, with the full date and timezone in the tooltip. Cached
values show (last known) until a successful sync; unavailable and no-location
states remain explicit.

The build check verifies the real bundled MapLibre worker route and JavaScript
MIME type. Browser preview was unavailable; WebGL rendering and touch gestures
still need a real browser/device check. Simplified country outlines and existing
route/photo overlays remain available when map detail cannot load.

## Photo viewer actions

**Add media** accepts mixed photo/video selections and tags the whole group with
one current GPS fix. Photos retain the 40 MB per-file limit. MP4, MOV (including
iPhone QuickTime files), WebM and M4V videos are accepted up to 250 MB per file.
Original bytes stay in device storage. There is no server video upload or
transcoding. The existing photo store and pin IDs are preserved.

Opening a pin shows an inline video player with native controls. Playback starts
on the user's action and stops on closing or changing the item. Browser codec
support varies; a playback failure keeps Download available for the original.
Save to Photos uses the native share sheet where supported, with Save Video for
videos and Save Image for pictures. iPhone playback/share behavior needs a device
check.

Trip backups include videos in `videos/` and photos in `photos/`, with original
names, types, hashes and shared pin references. Archives containing video use
manifest version 2; image-only exports remain version 1. The importer accepts
both versions, validates every original and merges atomically as before. The
total ZIP limit remains 2 GB, subject to available device memory/storage.

Daily plans now include real location photos, compact stop thumbnails and one
day cover. Area-only references are labelled. Captions, creators, source pages
and image licences are available in Photo credits. Reference images are separate
from personal memories and are not included in trip backups.

Clicking a pin opens a fixed screen-level viewer, outside the map DOM. It never
opens a Leaflet popup or pans the map; marker focus also has automatic panning
disabled. Originals use object-fit: contain and controls scroll inside the viewer
on short screens. Close or Escape returns to the same map view. Each viewer offers
Download for the original file and Delete for the selected pin attachment.
Deletion asks for confirmation, keeps other photos on that pin, removes empty
pins, and retains shared originals still used by other pins. Deletion changes
only this device.

**Add media** allows multiple library photos and videos in one selection. All selected
originals are attached to one pin using one current GPS fix and saved in a single
transaction. Any invalid file, location failure or failed write leaves the entire
selection unsaved; existing data stays intact. The limits are 40 MB per photo and 250 MB per video.
The viewer opens with Previous/Next controls for the group. Camera capture can
still provide a single photo through the same picker.

After adding or taking a photo with the iPhone picker, the app saves the original
and its pin locally, then opens this viewer automatically. On iPhone, **Save to
Photos** opens the native share sheet; choose **Save Image** to keep a Photos
library copy. iOS requires this confirmation: a website cannot silently write to
Photos, including when installed on the Home Screen. A resolved share operation
does not prove that Photos was the selected destination, so the app never claims
that the library copy was saved. Cancelling does not remove the map copy.

Files are prepared before the button tap, then passed directly to Web Share
without re-encoding, URLs, or location text. Other supported devices show Share;
Download remains available. If file sharing is unavailable on iPhone, touch and
hold the displayed image to use the browser's image save action. Device testing
is still required for the native camera and share sheet.

IndexedDB version 3 adds importedPoints without changing existing photo, pin,
route or live tracking stores. Import commits all added data in one transaction;
failed writes roll back together. Imported data is included in later exports.
