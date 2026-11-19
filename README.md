# Iceland Map

A map with two controls: **iPhone tracker** and **Add photo**.

OwnTracks on iPhone records locations in the background and sends them to the
private backend. Open the map to see the path and add photo pins.
See [iPhone setup](docs/iphone-setup.md).

## Local development (Node 22.16 or newer)

```powershell
npm.cmd install
npm.cmd run dev
```

Open `http://127.0.0.1:5173/`. The local server supplies a local-only owner identity,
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
schema-only migration in `drizzle/` before deploying.

## Private hosting

The Site stays owner-private. Browser requests use the platform's authenticated
visitor identity. OwnTracks uses the platform service header plus a separate,
HMAC-derived HTTP Basic password. Only authenticated browser visitors may read
locations or download the configuration. A service token does not provide a
browser identity. Location uploads acknowledge only successful durable writes;
retries deduplicate. No request payloads or credentials are logged.

Configure the runtime secret `OWNTRACKS_SERVICE_TOKEN` with this Site's service
access credential returned by Sites. Never put it in client source, Git, command
arguments, or a public configuration file. The authenticated configuration
download inserts the live Site URL and connection secrets for OwnTracks.

The app never caches API responses or the configuration in its service worker.
GPS paths are separately cached in IndexedDB; original photos remain device-local.

## Map sources

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright), with
normal on-demand street tile requests and no bulk/offline tile downloads.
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
