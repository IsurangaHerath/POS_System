# Deployment & CI/CD

Everything runs from one workflow: [`.github/workflows/pipeline.yml`](../.github/workflows/pipeline.yml).

```
SOURCE ─► BUILD ─► TEST ─► SECURITY ─► [CI passed] ─► DEPLOY ─► MONITOR
```

| When | What runs |
|---|---|
| Pull request to `main` | Source, Build, Test, Security. Merging is blocked until **CI passed** is green. |
| Merge (push) to `main` | The same checks, then staging deploy → staging smoke test → production deploy → production smoke test → release tag. Production rolls back automatically if its smoke test fails. |
| Every 15 minutes | Monitor: health and smoke checks of staging and production. Results go in the run summary only: the run never fails and sends no email. |
| Weekly (Monday 03:23 UTC) | The full set of checks, to catch newly published vulnerabilities and CodeQL findings. |
| Manual (**Actions → Pipeline → Run workflow**) | `deploy` (redeploy `main`), `ci-only`, or `monitor`. There's also a **rollback drill** option. |

## Stages

| Stage | Jobs | What it guarantees |
|---|---|---|
| Source | `Source` | Decides what runs, and records the commit, author and configuration in the summary. |
| Build | `Build (frontend)`, `Build (backend image)` | The Vite production bundle builds (kept as an artifact for 7 days). The backend Docker image builds and loads the app. |
| Test | `Lint (backend/frontend)`, `Test (backend)`, `Test (frontend)` | ESLint passes. Backend integration tests pass against a real MySQL 8 database (with a coverage table). Frontend unit tests pass. |
| Security | `npm audit`, `secret scan`, `CodeQL` | No high or critical vulnerabilities in production dependencies, no committed secrets, and static analysis passes. |
| Gate | `CI passed` | The single required check. It fails if any job above failed. |
| Deploy | `Deploy (staging)`, `Smoke test (staging)`, `Deploy (production)`, `Smoke test (production)`, `Rollback (production)`, `Release tag` | The **exact tested commit** is deployed through the Render API, and the pipeline waits until it's live. It then checks `/api/health` reports that commit and that the database and migrations are OK. |
| Monitor | `Monitor` | Production and staging are probed every 15 minutes. |

### Database migrations
Migrations run when the backend starts (`server.js`). Because staging deploys first, a broken migration fails on **staging's** database and production is never touched. If a migration fails, `/api/health` returns 503, which fails the smoke test.

### Automatic rollback
Production is rolled back to the deploy that was live before when either of these happens:
- The production smoke test fails.
- One service went live but the other failed to deploy.

The run is then marked failed, and no release tag is created.

## One-time setup

### 1. Render
1. **Turn off Auto-Deploy** on every Render service (*Settings → Build & Deploy → Auto-Deploy: No*). Otherwise Render deploys every push itself and bypasses the pipeline.
2. Create an **API key**: *Account settings → API Keys*.
3. Note each service's ID (`srv-…` for the web service, and the static site's ID). You'll find it in the dashboard URL or under *Settings*.
4. Make sure the backend's environment variables on Render include `NODE_ENV=production`, the database credentials, `JWT_SECRET`, `JWT_REFRESH_SECRET` and `ALLOWED_ORIGINS`.

### 2. Staging (recommended)
Until staging exists, production deploys directly after CI passes. It is still smoke-tested and rolled back on failure. To add staging:
1. Create a second MySQL database on Aiven (for example `pos_staging`). Load `database/schema.sql`, and `database/seed.sql` if you want demo data.
2. Create a staging **Web Service** (backend) and **Static Site** (frontend) on Render, from this repo and branch `main`, with the same build settings as production.
3. Point the staging backend at the staging database, and set the staging frontend's `VITE_API_URL` to the staging API (`https://<staging-backend>.onrender.com/api`).
4. Set the staging backend's `ALLOWED_ORIGINS` to the staging frontend URL.
5. Turn off Auto-Deploy on both.

### 3. GitHub
Go to *Settings → Secrets and variables → Actions*.

| Type | Name | Value |
|---|---|---|
| Secret | `RENDER_API_KEY` | Render API key |
| Variable | `PRODUCTION_BACKEND_SERVICE_ID` | `srv-…` |
| Variable | `PRODUCTION_FRONTEND_SERVICE_ID` | `srv-…` |
| Variable | `PRODUCTION_API_URL` | `https://pos-backend-f1wt.onrender.com/api` |
| Variable | `PRODUCTION_WEB_URL` | `https://pos-frontend-6zgs.onrender.com` |
| Variable | `STAGING_BACKEND_SERVICE_ID` | `srv-…` (optional) |
| Variable | `STAGING_FRONTEND_SERVICE_ID` | `srv-…` (optional) |
| Variable | `STAGING_API_URL` | staging API URL ending in `/api` (optional) |
| Variable | `STAGING_WEB_URL` | staging frontend URL (optional) |
| Secret | `SMOKE_USERNAME`, `SMOKE_PASSWORD` | Optional. A low-privilege user (for example a cashier) that exists in **both** databases. It enables authenticated smoke checks. |

Delete the old `RENDER_API_DEPLOY_HOOK` and `RENDER_FRONTEND_DEPLOY_HOOK` secrets; they are no longer used.

Under *Settings → Environments*, `staging` and `production` are created automatically on the first deploy. To require a manual approval before production, add **Required reviewers** to the `production` environment; no workflow change is needed.

### 4. Branch protection
Go to *Settings → Branches → Add rule* for `main`:
- Require a pull request before merging.
- Require status checks to pass, and select **CI passed**.
- Require branches to be up to date before merging.
- Do not allow force pushes.

Each run's **Source** summary includes a *Configuration* table showing which of these settings are present.

## Day-to-day

- **Ship a change:** open a PR, wait for **CI passed**, then merge. Staging and production deploy automatically.
- **See what's live:** open the latest *Monitor* run, or `GET /api/health` (`version` is the deployed commit).
- **Manual rollback:** in Render, open the service → *Events* → pick the previous deploy → *Rollback*. Or run `node scripts/ci/render-deploy.mjs rollback --service <id> --to <deployId>` with `RENDER_API_KEY` set.
- **Rollback drill:** run the workflow manually with **mode = deploy** and **rollback_drill** ticked. The production smoke test fails on purpose and the automatic rollback runs.

## Running the checks locally

```bash
# backend: lint + integration tests (uses the docker-compose MySQL on port 3307,
# in a separate pos_test database that is rebuilt on each run)
cd backend && npm run lint && npm test

# frontend
cd frontend && npm run lint && npm test && npm run build

# smoke-test any environment
node scripts/ci/smoke-test.mjs --name local --api http://localhost:5000/api --web http://localhost:5173
```
