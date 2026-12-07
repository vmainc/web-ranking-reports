# `/_nuxt/*.js` 503 and a broken app after deploy

## What you see

Browser console: many `Failed to load resource: 503` on `/_nuxt/<hash>.js`. Rank tracking (and other Vue pages) may not load API routes because the client bundle never finished loading.

## Common causes

1. **Deploy window** — `docker compose … up` restarts the `web` container for 30–90s; Cloudflare returns **503** when origin is unreachable.
2. **Stale HTML + new image** — cached page references old chunk hashes (fixed by `wrr-build-id` health check in PR #33+).
3. **Cloudflare caching a bad edge response** — purge cache after deploy.
4. **`web` restart loop** (OOM) — check `docker ps` and `docker logs web` on the VPS.
5. **Cloudflare + Nuxt `rel=prefetch` (console 503, usually harmless)** — Nuxt used to emit `<link rel="prefetch" href="/_nuxt/*.js">` in the document head (DevTools points at line numbers in the HTML). Cloudflare answers those prefetch requests with **503** / `cf-speculation-refused`. **Normal** `<script type="module" src="/_nuxt/...">` loads still return **200**. We strip prefetch links in `nuxt.config` (`build:manifest` + `render:html`) so the console stays clean behind Cloudflare.

## Fix immediately (no code)

1. Cloudflare → **Caching** → **Purge Everything** (or turn on **Development Mode** for 3 hours).
2. Close the tab; open **Incognito** and load the site again.
3. On the VPS:

```bash
cd ~/web-ranking-reports
docker ps -a --format 'table {{.Names}}\t{{.Status}}'
docker inspect $(docker ps -qf name=web | head -1) --format 'Restarts={{.RestartCount}} OOM={{.State.OOMKilled}}'
docker logs --tail 100 $(docker ps -qf name=web | head -1)
```

If **RestartCount** climbs or **OOMKilled=true**, increase VPS RAM or temporarily disable heavy crons in `infra/.env` (`BACKLINKS_WEEKLY_CRON_ENABLED=false`, etc.) and redeploy.

## Cloudflare settings (recommended)

- **Rocket Loader**: Off for this zone (breaks module scripts).
- Cache rule: **Bypass cache** for URL path does not contain `/_nuxt/`.
- Cache rule: **Standard** or **Cache everything** only for `/_nuxt/*` (respect origin `immutable`).

## Verify chunks from your machine

```bash
curl -sI 'https://webrankingreports.com/_nuxt/ANY_HASH_FROM_CONSOLE.js' | head -5
curl -s 'https://webrankingreports.com/api/health'
```

Chunks should be **HTTP 200**; health should be `{"ok":true,"build":"…"}`.