# Deployment & CI/CD

One workflow: [`.github/workflows/pipeline.yml`](../.github/workflows/pipeline.yml).

```
1. Test (backend) ─┐
                   ├─► 3. Deploy ─► 4. Verify      (only on push to main)
2. Build (frontend)┘
```

| Step | What it does | Runs on |
|---|---|---|
| 1. **Test (backend)** | Starts MySQL 8, then runs `npm ci`, `npm run lint` and `npm test` (integration tests) | Every push to `develop` or `main`, and every PR |
| 2. **Build (frontend)** | Runs `npm ci`, `npm run lint`, `npm test` and `npm run build` | Same as step 1, and at the same time |
| 3. **Deploy** | Deploys the exact tested commit to Render through the Render API, backend first and then frontend, and waits until each is live | Push to `main` only, and only if steps 1 and 2 passed |
| 4. **Verify** | Smoke test: `/api/health` reports the new commit, the database is OK, and the frontend loads | After Deploy |

Startup migrations run when the new backend starts. If one fails, `/api/health` returns 503 and **Verify** fails.

## Setup

1. **Render:** turn **Auto-Deploy off** on the backend and frontend services, so only the pipeline deploys. Create an API key with only the Deploys permissions: *Deployment information: Read* and *Run deployments: Run*.
2. **GitHub** (*Settings → Secrets and variables → Actions*):

   | Type | Name | Value |
   |---|---|---|
   | Secret | `RENDER_API_KEY` | Render API key |
   | Variable | `PRODUCTION_BACKEND_SERVICE_ID` | `srv-dc8s7gafngtc73fedu0g` |
   | Variable | `PRODUCTION_FRONTEND_SERVICE_ID` | `srv-dc8s7ki9lscs739nkp5g` |
   | Variable | `PRODUCTION_API_URL` | `https://pos-backend-f1wt.onrender.com/api` |
   | Variable | `PRODUCTION_WEB_URL` | `https://pos-frontend-6zgs.onrender.com` |

   Each value works as either a **Secret** or a **Variable**. Keep the API key a Secret. If any value is missing, **Deploy** is skipped, and a warning names the missing ones.
3. **Branch protection** for `main`:
   - Require a pull request.
   - Require the **Test (backend)** and **Build (frontend)** checks to pass.

## Day-to-day

- **Branches:** `develop` for day-to-day work and `main` for production. There are no other long-lived branches.
- **Work:** commit and push to `develop`. Test and Build run on every push.
- **Release:** open a PR from `develop` to `main`, wait for the two green checks, then merge. Deploy and Verify run automatically.
- **Dependencies:** Dependabot is off. Update packages yourself on `develop` (`npm outdated`, then `npm install <pkg>@latest`), and let the pipeline test them.
- **Redeploy without a code change:** *Actions → Pipeline → Run workflow* (on `main`).
- **Roll back:** in Render, open the service → *Events* → pick the previous deploy → *Rollback*. Or run `node scripts/ci/render-deploy.mjs rollback --service <id> --to <deployId>` with `RENDER_API_KEY` set.
- **Check what's live:** `GET /api/health`. Its `version` field is the deployed commit.

## Run the checks locally

```bash
cd backend  && npm run lint && npm test                    # uses the docker-compose MySQL (separate pos_test DB)
cd frontend && npm run lint && npm test && npm run build
node scripts/ci/smoke-test.mjs --name local --api http://localhost:5000/api --web http://localhost:5173
```
