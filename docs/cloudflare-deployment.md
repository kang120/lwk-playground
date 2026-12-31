# Deploy LWK Playground to Cloudflare

Start with a public `workers.dev` address on the Workers Free plan. Portfolio and Exchange are public. Trip, its location history, and Finance require Google sign-in. Owner credentials protect tracker setup, and separate phone credentials protect uploads.

## Sign in and connect the database

Open PowerShell on the computer with this project. The project includes Wrangler. On a fresh checkout, run `npm.cmd ci` from the project folder to install its dependencies.

```powershell
Set-Location -LiteralPath 'C:\Users\PC\Documents\LWK Playground'
npx.cmd wrangler login
npx.cmd wrangler whoami
```

Approve the browser sign-in and confirm that `whoami` shows the account containing your existing `lwk-playground` D1 database. List its databases to find the UUID.

```powershell
npx.cmd wrangler d1 list
```

In the project's root `wrangler.jsonc`, check that `database_id` matches the UUID on the `lwk-playground` row. The application uses the binding named `DB`.

## Publish the first version

```powershell
npx.cmd wrangler d1 migrations apply DB --remote
npx.cmd wrangler deploy
```

Confirm the migration for `lwk-playground`. Wrangler builds the frontend, uploads its static files, and publishes the Worker. If prompted, register your account's `workers.dev` subdomain. Open the HTTPS URL printed by Wrangler.

### Apply the tracker index to an existing deployment

The tracker index can be added to the existing D1 database before publishing any Worker changes. Run this against the `lwk-playground` database:

```powershell
npx.cmd wrangler d1 execute lwk-playground --remote --file=drizzle/0002_tracker_device_sequence.sql
```

The index lets D1 seek directly to a device's next sequence when fetching a page. The later migration is safe to run if the index already exists.

## Enable Google sign-in for Trip and Finance

1. In Google Cloud, configure the OAuth consent screen and create a **Web application** OAuth client. Register `https://YOUR_HOST/api/auth/google/callback` as an authorized redirect URI for each site hostname. Add your Google account as a test user if the consent screen is in testing mode. [Google OpenID Connect setup](https://developers.google.com/identity/openid-connect/openid-connect)
2. Save the client ID and secret with Wrangler. To limit Trip and Finance to specific accounts, set `TRIP_ALLOWED_EMAILS` to a comma-separated list of Google email addresses. With an empty allowlist, any verified Google account that can complete your OAuth consent flow can view these pages.

```powershell
npx.cmd wrangler secret put GOOGLE_CLIENT_ID
npx.cmd wrangler secret put GOOGLE_CLIENT_SECRET
npx.cmd wrangler secret put TRIP_ALLOWED_EMAILS
```

3. Open `/#trip` and `/#finance` in a private browser window and select **Continue with Google**. After signing in, verify each page loads. Use **Sign out** in the header and check that both pages ask for sign-in again.

For local development, register `http://127.0.0.1:5173/api/auth/google/callback` with a Google OAuth client and put its `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and optional `TRIP_ALLOWED_EMAILS` in the ignored `.env.local` file. Restart the local server after editing it.

## Enable iPhone setup

Generate two different long random ASCII passwords in your password manager. Store both there. Run each command and paste its corresponding value at Wrangler's hidden prompt.

```powershell
npx.cmd wrangler secret put OWNTRACKS_SERVICE_TOKEN
npx.cmd wrangler secret put TRACKER_ADMIN_PASSWORD
```

The first secret lets the Worker derive a device password. The second is your browser password for viewing tracker setup. Cloudflare activates each secret as you save it.

1. Sign in with Google and visit `/api/tracker/status` on the printed address. Expect `configured: true`, `ownerPasswordLogin: true`, and a count of zero on a new database.
2. Open `/#trip` on that address. Choose **iPhone tracker → Show connection settings**. At the browser sign-in prompt, enter username `owner` and your `TRACKER_ADMIN_PASSWORD`. You can also open `/api/tracker/settings` directly in Safari.
3. To test phone uploads, save your existing OwnTracks connection settings first. In OwnTracks, select HTTP mode, enable authentication, and enter the URL, username and device password from the Cloudflare setup screen. Clear the old custom **HTTP Headers** field. Publish a location from your configured iPhone and refresh the status endpoint to check the count. The map displays locations for the iPhone already selected in this project.

## Move lwk20.com after testing

First export a trip backup from the existing site on each device that holds original media. A browser backup import restores that device's history. To populate the shared backend, transfer the existing `tracker_points` rows, including their original `sequence` values, to the new D1 database. The browser uses those sequences to resume syncing. For a production cutover, migrate history before sending new phone locations into the destination database, or reconcile both sets of rows and their sequences first.

Once the data and tracking are verified, add `lwk20.com` as an active Cloudflare DNS zone and preserve its other DNS records. Under **Workers & Pages → lwk-playground → Settings → Domains & Routes**, add `lwk20.com` as a **Custom Domain**. Resolve any conflicting DNS record for that hostname during the cutover. Add `https://lwk20.com/api/auth/google/callback` to the Google OAuth client. Then open the tracker settings on `https://lwk20.com` and use that domain for your phone's upload URL.

[Cloudflare CLI guide](https://developers.cloudflare.com/workers/get-started/guide/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [Custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
