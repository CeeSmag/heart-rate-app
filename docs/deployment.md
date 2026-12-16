# Deployment Setup (Vercel — T0.10)

This repository is pre-configured for static HTTPS hosting on **Vercel** via [`vercel.json`](../vercel.json).

## What is Configured in the Repository

- **Framework preset:** Vite
- **Install command:** `npm ci`
- **Build command:** `npm run build` (`tsc --noEmit && vite build`)
- **Output directory:** `dist`
- **Deployments:** production from `main`, a preview deployment for every Pull Request and every other branch (Vercel's default Git behaviour)
- **Security headers:** a strict Content Security Policy (only files of the app itself, no inline scripts or styles, no connections to other servers), `Permissions-Policy` with only the camera, HSTS, `Referrer-Policy` and `X-Content-Type-Options`. An inline `<style>`, `style="…"` in HTML or a script from another site will therefore not work in production, although it does with `npm run dev`.
- **Caching:** browsers check every file on every load (the default of Vercel). The service worker keeps the app's files on the phone anyway. Do not add a long `Cache-Control`: Vercel sends it with a 404 too, so a file that is missing for a moment during an update would stay missing in that browser.
- **Missing files:** a missing file in `/assets/` gives a 404 and never the app's HTML.
- **Routing:** `/spike` serves the P1 technical spike page directly; all other routes except `/assets/` fall back to `/index.html`. Real files in `dist` are always served first.

## Connecting the Repository to Vercel (One-Time Step)

### Option A: Dashboard

1. Sign in to [Vercel](https://vercel.com/) and click **Add New… → Project**.
2. Import the GitHub repository `CeeSmag/heart-rate-app`.
3. Vercel reads `vercel.json` (`npm run build` → `dist`); keep the defaults and click **Deploy**.
4. Under **Settings → Git**, confirm the **Production Branch** is `main`. Preview deployments for PRs are on by default, and the Vercel GitHub app comments on each PR with its preview URL.
5. Verify by opening a test PR and opening `<preview-url>/spike/` on a phone.

### Option B: CLI

```bash
npm install --global vercel@latest
vercel login
vercel link          # create or pick the Vercel project for this folder
vercel git connect   # connect the GitHub repo for automatic PR previews
vercel               # preview deployment
vercel --prod        # production deployment
```

`vercel link` writes a local `.vercel/` folder, which is git-ignored.

## Local Phone Testing Alternative (HTTPS over LAN)

While developing locally before connecting Vercel:

```bash
npm run dev
```

Open `https://<your-lan-ip>:5173/spike/` on a phone on the same Wi-Fi network and accept the self-signed certificate warning (provided by `@vitejs/plugin-basic-ssl`).
