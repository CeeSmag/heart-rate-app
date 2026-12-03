# Deployment Setup (Netlify — T0.10)

This repository is pre-configured for static HTTPS hosting on **Netlify** via [`netlify.toml`](../netlify.toml).

## What is Configured in the Repository

- **Build command:** `npm run build` (`tsc --noEmit && vite build`)
- **Publish directory:** `dist`
- **Node version:** `22`
- **Deploy contexts:** `production` (from `main`), `deploy-preview` (per Pull Request), and `branch-deploy`
- **Routing:** `/spike` serves the P1 technical spike page directly; all other routes fall back to `/index.html`

## Connecting the Repository to Netlify (One-Time Dashboard Step)

Because connecting a GitHub repository to Netlify requires authenticating with your Netlify account:

1. Sign in to [Netlify](https://app.netlify.com/) and click **Add new site → Import an existing project**.
2. Choose **GitHub** and select `CeeSmag/heart-rate-app`.
3. Netlify will auto-detect `netlify.toml` (`npm run build` → `dist`).
4. Under **Site configuration → Build & deploy → Continuous deployment**:
   - **Production branch:** `main`
   - **Deploy Previews:** Automatically build deploy previews for all pull requests
5. Under **Deploy notifications**, enable **GitHub pull request comments** so every PR receives a clickable HTTPS preview URL for immediate phone testing.
6. Verify by opening a test PR and opening the generated `https://deploy-preview-<N>--<site>.netlify.app/spike/` URL on a phone.

## Local Phone Testing Alternative (HTTPS over LAN)

While developing locally before connecting Netlify:

```bash
npm run dev
```

Open `https://<your-lan-ip>:5173/spike/` on a phone on the same Wi-Fi network and accept the self-signed certificate warning (provided by `@vitejs/plugin-basic-ssl`).
