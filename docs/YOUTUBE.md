# YouTube integration

Per-site YouTube channel reporting for Web Ranking Reports. First intended site: Virtual Market Advantage (VMA).

YouTube uses the existing Google OAuth client (`/api/google/callback`) with incremental scopes. Tokens for YouTube are stored on the site’s `youtube` integration so a Brand Account sign-in cannot overwrite Analytics / Search Console tokens.

## Google Cloud (same project as the existing OAuth client)

1. Enable **YouTube Data API v3**.
2. Enable **YouTube Analytics API**.
3. On the OAuth consent screen, add:
   - `https://www.googleapis.com/auth/youtube.readonly`
   - `https://www.googleapis.com/auth/yt-analytics.readonly`
4. If the app is in Testing, add the Google / Brand Account users who will connect channels.
5. No new redirect URI is required. YouTube reuses `https://webrankingreports.com/api/google/callback` (or `http://localhost:3000/api/google/callback` locally).

## Environment

No new required secrets. Optional daily sync (same pattern as Facebook):

| Variable | Purpose |
|----------|---------|
| `SOCIAL_YOUTUBE_CRON_ENABLED` | `true` to run the daily due-only YouTube snapshot sync |
| `SOCIAL_YOUTUBE_CRON_TZ` | Optional; default `America/Chicago` |
| `SOCIAL_YOUTUBE_CRON_EXPRESSION` | Optional; default `0 7 * * *` |

Existing Google OAuth settings in Admin → Integrations are reused.

## PocketBase

Production applies migrations with PocketBase stopped:

```bash
./infra/run-pb-migration.sh 1799200000_youtube_integration.js
```

Local / non-production can also run:

```bash
cd apps/web
node scripts/add-social-meta-collections.mjs
```

The migration appends:

- `integrations.provider`: `youtube` (also `google_calendar` and `google_local_services_ads` if missing)
- social collections: provider `google`, platform `youtube`, asset `youtube_channel`

Snapshots reuse `social_metric_snapshots`. Recent uploads reuse `social_posts`.

## Connect flow

1. Site → Add integration → YouTube (or `/sites/{id}/youtube`).
2. Grant YouTube access. If Google is already connected without YouTube scopes, this incremental consent leaves GA/GSC tokens in place.
3. Pick the channel. YouTube OAuth is per channel identity: if you manage Brand Accounts, use **Connect a different channel** and choose that Brand Account when Google asks.
4. Reports read stored snapshots only. Use **Refresh data** or wait for the daily cron.

## Reports

The report builder **YouTube** module shows channel stats, period metrics with previous-period comparison, top videos, and traffic sources. Preview, PDF, and scheduled email use the same module. Period comparison is omitted when the previous period has no snapshots, and a zero baseline does not render as `+100%`.
