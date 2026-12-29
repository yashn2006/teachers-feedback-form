# Backend setup (Express + TypeScript + Supabase)

Copy these files over your repo (same paths), then:

1. `npm install`
2. Supabase: create a project -> Project Settings -> Database -> copy the connection string
   (URL-encode special characters in the password, e.g. `@` -> `%40`).
3. `cp .env.example .env` and set `DATABASE_URL`, `JWT_SECRET` (long random string),
   optionally `DEEPSEEK_API_KEY` or `GEMINI_API_KEY` for AI question generation
   (without keys a built-in mock generator is used).
4. Create tables: `npm run db:schema` (or paste `supabase/schema.sql` in the Supabase SQL Editor).
   Re-run this step after a backend update to apply schema changes to an existing database without reseeding it.
5. Either
   - real use: `npm run admin:create -- --email you@college.edu --name "Your Name" --password "..."`
     (HOD: add `--role hod --course "B.Sc. IT"`), or
   - demo data (development only): `ALLOW_DEMO_SEED=1 npm run db:seed`
     (seeded students log in with the roll number and demo password `Password@123`).
     The seed command refuses to run unless `ALLOW_DEMO_SEED=1` is set. It also refuses hosted
     Supabase hosts (`*.supabase.co`, `*.pooler.supabase.com`) unless you add `--force`, because
     demo seeding can overwrite real data. The environment variable must be set for the seed
     process (on Windows PowerShell: `$env:ALLOW_DEMO_SEED="1"; npm run db:seed`).
6. `npm run dev` -> http://localhost:3000
7. Tests (need a local throwaway Postgres, they wipe it): set TEST_DATABASE_URL, then `npm test`.

Behind a proxy/host (Render, Railway, etc.) set `TRUST_PROXY=1` and `NODE_ENV=production`, build with `npm run build`.

## Production: Cloudflare Pages + Node API

Pages serves the Vite build and runs the function in `functions/api/[[path]].ts` for `/api` and `/api/*`. It does not run `server.ts`. The function forwards requests to Express on an HTTPS Node host. The browser continues to use relative `/api/...` URLs and receives its existing HttpOnly cookies on the Pages domain.

Use the Node version in `.node-version` on both hosts. This deployment change uses the existing Supabase database and does not require a schema or data update.

1. Deploy the same GitHub repository as a **Node web service** (for example, on Render). Use the repository root, `npm ci --include=dev` as the build command, and `npm run start:api` as the start command. The host supplies `PORT`. On Render, leave its health-check path blank to use its default TCP probe; the database health check is available through Pages.
   - Set `NODE_ENV=production`, plus the existing `DATABASE_URL` and `JWT_SECRET`, on the Node service. If the host needs IPv4, use the Supabase **session pooler** connection string for the same database. Set the existing optional AI configuration there if in use.
   - Generate a separate random 32-byte secret (for example, 64 hexadecimal characters) and set it as `API_PROXY_SECRET` on the Node service and as a **secret** in the Pages **Production** environment. The Node API requires this secret on requests from Pages. Its login rate limiter uses the client IP that Pages supplies, so leave `CF-Connecting-IP` available to the function.
2. In the existing Git-connected Pages project, use the **repository root** and output directory `dist`. Set `SKIP_DEPENDENCY_INSTALL=1` and use build command `npm ci --include=dev && npm run build`. Vite copies `public/_routes.json` into `dist`; Pages bundles `functions/` from the repository root. Use a Functions compatibility date of `2025-04-01` or later.
   - In the Pages **Production** runtime environment, set `API_ORIGIN` to the Node service's actual HTTPS origin, with no path (for example, its provider-assigned hostname, prefixed by `https://`). Use a different host from the Pages site. The browser build does not need API variables or database credentials.
   - Deploy the Node service and set both Pages bindings before redeploying Pages from GitHub. To enable API access on Pages previews, use separate Preview bindings pointing to a staging API and its own proxy secret.

After the production deployment, check the routing without sending credentials:

```sh
curl -i https://sies.teacher-feedback-form.coreegin.com/api/health
curl -i -H "Content-Type: application/json" --data '{}' https://sies.teacher-feedback-form.coreegin.com/api/auth/admin/login
curl -i -H "Content-Type: application/json" --data '{}' https://sies.teacher-feedback-form.coreegin.com/api/auth/student/login
```

Health should return `200` with `{"ok":true}`. Both login probes should return `400` JSON with `code: "VALIDATION"`, which confirms the POST reached the Express handler. Then sign in with authorized staff and student accounts in the browser to verify both sessions on the production domain.

## Production: AWS Amplify Hosting (single React + Express deployment)

This repository can also be deployed as one Express compute application on AWS Amplify Hosting. The Express server serves the Vite-built React app and the `/api/*` endpoints from the same origin. Supabase remains the database; the Cloudflare Pages proxy in `functions/` is not used by this deployment.

1. Push the repository to GitHub and create an Amplify Hosting app connected to the repository and branch. Keep the app root at the repository root.
2. Amplify reads `amplify.yml`. It installs dependencies, runs the Vite production build, bundles `server.ts`, and creates `.amplify-hosting/` using `bin/amplify-package.sh`.
3. In Amplify **Hosting → Environment variables**, add the production values below. Do not commit real values to Git:
   - `NODE_ENV=production`
   - `DATABASE_URL` — Supabase PostgreSQL connection URI (URL-encode special characters in the password).
   - `JWT_SECRET` — a unique random secret with at least 32 characters.
   - `AI_PROVIDER=gemini` and `GEMINI_API_KEY`, or `AI_PROVIDER=deepseek` and `DEEPSEEK_API_KEY`, if AI generation is enabled. The app can use its built-in mock provider if no AI key is configured.
   - Optional: `GEMINI_MODEL`, `DEEPSEEK_MODEL`, `DATABASE_SSL`, and `DB_POOL_MAX`.
4. Redeploy the branch after saving environment variables. Amplify routes static file requests to its static artifact and all other requests to the Express compute entry point.
5. Verify `https://YOUR-AMPLIFY-DOMAIN/api/health` returns `{"ok":true}`. Then test the frontend, staff/student login, form submission, and AI features using authorized test accounts.
6. Apply the database schema to the Supabase project once, if it has not already been applied: `npm run db:schema`. Create the first staff administrator using `npm run admin:create -- --email you@college.edu --name "Your Name" --password "A-strong-password"` from a trusted local environment with the production database variables set. Do not put administrator credentials in Amplify build commands.

Notes:
- The Amplify compute manifest currently targets the AWS-documented `nodejs22.x` runtime. The Amplify build uses Node 22 as well.
- The deployment bundle intentionally keeps `dist/` beside the Express entrypoint because `server.ts` serves the SPA fallback from `process.cwd()/dist`.
- The existing Cloudflare Pages `functions/api/[[path]].ts` proxy is retained for the existing Cloudflare deployment, but Amplify does not execute that function.
- Never set `API_PROXY_SECRET` for the single-origin Amplify deployment; that secret is only for the Cloudflare Pages-to-Node-host proxy setup.
