# LinguaBook — Netlify frontend deploy

This repository is a monorepo. Netlify hosts the static PWA frontend only. The Node.js gateway, Python AI service, and PostgreSQL database must be deployed separately.

## Netlify site

The root-level `netlify.toml` configures:

- Base directory: `frontend`
- Publish directory: `.`
- Functions directory: `netlify/functions`
- API route: `/api/*`

Connect the Netlify site to GitHub repository `MUHAMMADSHER123/linguabook`, production branch `main`. Netlify should read the root-level `netlify.toml`. If the UI asks for settings manually, use base `frontend`, publish `.`, build command `echo 'LinguaBook static frontend ready'`, functions directory `netlify/functions`.

Set the Netlify environment variable `API_ORIGIN` only after the gateway is deployed. It must be the HTTPS origin only, for example `https://your-gateway.example.com` — no trailing path such as `/api`. Give the variable Functions/runtime scope and redeploy after changing it.

## Backend services

Use three separate services:

1. **Neon PostgreSQL** — create a database and copy its pooled or direct connection string as `DATABASE_URL`. Enable SSL; set `PGSSL=true` on the gateway.
2. **Node gateway** — deploy the repository using Dockerfile `gateway-node/Dockerfile` with the repository root as the Docker build context. It listens on the platform-provided `PORT` (default 3000).
3. **Python AI** — deploy `ai-python/Dockerfile` with `ai-python` as the build context. It listens on port 8000. Do not expose it publicly unless required; the gateway calls it using `AI_SERVICE_URL` and authenticates with `INTERNAL_SERVICE_SECRET`.

The gateway and AI service must use the exact same randomly generated `INTERNAL_SERVICE_SECRET`. Use a separate random `JWT_SECRET` (at least 32 characters). Never put these secrets in GitHub, frontend files, or Netlify build output.

### Gateway environment variables

Required:

- `DATABASE_URL` — Neon connection string
- `JWT_SECRET` — random secret, at least 32 characters
- `INTERNAL_SERVICE_SECRET` — random secret shared with the AI service
- `TELEGRAM_BOT_TOKEN` — BotFather token
- `GOOGLE_CLIENT_ID` — Google OAuth Web client ID
- `APP_ORIGIN` — exact public Netlify URL, e.g. `https://linguabook-8tt8.netlify.app`
- `AI_SERVICE_URL` — AI service HTTPS/private origin, without a route suffix
- `ADMIN_PASSWORD_HASH` — salted scrypt hash, never the plain password
- `COOKIE_SECURE=true`
- `TRUST_PROXY=1`
- `PGSSL=true`

Optional:

- `TELEGRAM_BOT_NAME` — bot username without the @
- `PORT` — supplied by the host
- `NODE_ENV=production`

### Python AI environment variables

- `GEMINI_API_KEY` — Google AI Studio API key
- `GEMINI_MODEL` — optional model override supported by the code
- `INTERNAL_SERVICE_SECRET` — exactly the same value as the gateway
- `LOG_LEVEL=INFO`

### AI key security

The admin panel never accepts or stores provider API keys in the browser. Set `GEMINI_API_KEY` only on the Python AI service and keep `INTERNAL_SERVICE_SECRET` on both backend services. The admin panel checks only whether the AI service is configured; it never reads or returns secret values. Older browser-stored AI settings are removed when the updated frontend loads. If a key was previously entered into the old browser form, rotate it in the provider console before relying on the new setup.

### Admin password hash

From the repository root, generate a salted hash locally. Do not share or commit the plain password:

```sh
read -s -p "Admin password: " ADMIN_PASSWORD; echo
ADMIN_PASSWORD_HASH="$(printf '%s' "$ADMIN_PASSWORD" | node gateway-node/hash-admin-password.js)"
unset ADMIN_PASSWORD
printf '%s\n' "$ADMIN_PASSWORD_HASH"
unset ADMIN_PASSWORD_HASH
```

Copy only the resulting hash into the gateway's `ADMIN_PASSWORD_HASH` environment variable. The admin login page is `/admin/`.

## OAuth and Telegram setup

- Google Cloud Console: add the exact Netlify production origin to the OAuth Web client's Authorized JavaScript origins. Set that client ID as `GOOGLE_CLIENT_ID` on the gateway.
- Telegram BotFather: configure the bot domain to the Netlify production hostname. Set its token and username on the gateway.
- Gemini: create an API key in Google AI Studio and set it only on the Python AI service.

## Finish and verify

1. Deploy the Netlify frontend from the connected `main` branch.
2. Deploy Neon, gateway, and AI service; set all server-side environment variables.
3. Set Netlify `API_ORIGIN` to the gateway's HTTPS origin and redeploy.
4. Open `/api/health`, complete Google or Telegram sign-in, open `/admin/`, sign in with the admin password, and test tutor, lesson generation, voice, dictionary, and progress persistence.
5. Do not consider the app fully operational until those live tests pass.

Netlify Functions are a proxy only. They do not host the Express gateway, FastAPI service, or PostgreSQL database.
