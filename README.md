# ReleasePilot

[![CI](https://github.com/DARWINFLOREZ10/releasepilot/actions/workflows/ci.yml/badge.svg)](https://github.com/DARWINFLOREZ10/releasepilot/actions/workflows/ci.yml)

A feature-flag control plane. I create flags, assign a stable cohort, refuse a stale write, and store the change in an audit row.

**Live:** https://releasepilot-bj4q.onrender.com. It runs in demo mode, so anyone can open the console without a key, create flags, and change them. It runs on Render's free plan, so the first request after idle time waits for the instance to start and the shared data resets on every restart.

**Stack:** TypeScript, Next.js App Router, React, Node.js 24 with `node:sqlite`, Docker, and Render. CI runs ESLint, `tsc`, the test suite, the production build, and a Docker smoke test.

**Status:** I built this as a portfolio system. One SQLite file, one admin key, and one read-only evaluate key. It runs as a single instance, not as a hosted flag service.

## Problem

A boolean flag does not answer three questions a rollout actually has: will this subject stay in the cohort if the percentage goes up, does an emergency off switch beat the percentage, and what happens when two people save at once.

## Design

```mermaid
flowchart LR
  Operator[Operator] -->|x-admin-key| UI[Next.js UI]
  UI --> API[Route handlers]
  Service[Application server] -->|x-evaluate-key| API
  Probe[Platform probe] --> Health["/api/health"]
  API --> Limit[Rate limit]
  Limit --> Auth[Key check]
  Auth --> Engine[Evaluator]
  Auth --> Store[(SQLite)]
  Health --> Store
```

- **Cohort.** SHA-256 of salt, flag key, and subject maps into 10,000 buckets. A subject included at 25% stays included at 40%. The evaluator does not write a row per subject, and the salt never leaves the server.
- **Kill switch.** `enabled=false` returns false even when the rollout is 100%.
- **Conflicts.** `PATCH` requires the current `version`. The update and the audit insert commit together. A stale version returns 409.
- **Secrets.** `ADMIN_KEY` opens every route. `EVALUATE_KEY` opens only `POST /api/evaluate`. Both stay in the environment, must be at least 24 characters, and are compared in constant time. The browser keeps the typed admin key in memory for the tab and sends it as `x-admin-key`.
- **Demo mode.** With `DEMO_MODE=true` the routes skip the key check, the console opens without the unlock step, and an empty database is seeded with four flags and their history. The rate limit still applies and visitors can hold at most 50 flags. Without it every route asks for a key.
- **Errors.** Every failure has the same body, `{ "error": { "code", "message" } }`, with codes such as `validation_failed`, `version_conflict`, `unauthorized`, `rate_limited`, and `limit_reached`.

I keep `lib/` split by responsibility so each route handler is a single call:

| File | Responsibility |
| --- | --- |
| `lib/cohort.ts` | Bucket hashing and the decision |
| `lib/flag-store.ts` | SQLite schema, transactions, and the audit trail |
| `lib/validation.ts` | Request body parsing with explicit messages |
| `lib/auth.ts` | Admin and evaluate key checks |
| `lib/rate-limit.ts` | Per-address request budget |
| `lib/demo.ts` | Demo switch, seed flags, and the flag cap |
| `lib/http.ts` | JSON responses and the error envelope |
| `lib/handlers.ts` | One function per endpoint, composing the above |

## Run

Node.js 24 LTS, the version in `.nvmrc`, CI, and the Docker image. It ships `node:sqlite` without a flag.

```bash
cp .env.example .env.local
```

Fill in `ADMIN_KEY` and `EVALUATE_KEY` in `.env.local`, each at least 24 characters. I generate them with:

```bash
openssl rand -base64 32
```

```bash
npm install
npm run dev
```

Open `http://localhost:3000` and unlock the console with the admin key. Setting `DEMO_MODE=true` in `.env.local` opens it without a key and seeds the sample flags. The database file is `data/releasepilot.db` and is gitignored.

The same image Render runs can be started locally. The volume keeps the database across restarts:

```bash
docker build -t releasepilot .
```

```bash
docker run --rm -p 3000:3000 -v releasepilot-data:/app/data \
  -e ADMIN_KEY="$(openssl rand -base64 32)" \
  -e EVALUATE_KEY="$(openssl rand -base64 32)" \
  releasepilot
```

### API

```bash
export RELEASEPILOT_URL=http://localhost:3000
```

Create a flag. It starts disabled at 0%:

```bash
curl -s -X POST "$RELEASEPILOT_URL/api/flags" \
  -H "x-admin-key: $ADMIN_KEY" -H 'content-type: application/json' \
  -d '{"key":"new_checkout","description":"Gradual release of the checkout flow"}'
```

```json
{"key":"new_checkout","description":"Gradual release of the checkout flow","enabled":false,"rollout":0,"version":1,"updated_at":"2026-11-30T16:57:30.211Z"}
```

Turn it on for 25%, sending the version I read:

```bash
curl -s -X PATCH "$RELEASEPILOT_URL/api/flags/new_checkout" \
  -H "x-admin-key: $ADMIN_KEY" -H 'content-type: application/json' \
  -d '{"version":1,"enabled":true,"rollout":25}'
```

Sending version 1 again is refused, because the flag is now at version 2:

```json
{"error":{"code":"version_conflict","message":"Flag new_checkout is at version 2; reload and retry"}}
```

Evaluate a subject with the read-only key:

```bash
curl -s -X POST "$RELEASEPILOT_URL/api/evaluate" \
  -H "x-evaluate-key: $EVALUATE_KEY" -H 'content-type: application/json' \
  -d '{"key":"new_checkout","subject":"account-42"}'
```

```json
{"key":"new_checkout","subject":"account-42","version":2,"enabled":false,"bucket":2798,"reason":"rollout"}
```

In demo mode the same requests work without the key headers.

Read the flag and its last 50 audit entries, each with the state before and after:

```bash
curl -s "$RELEASEPILOT_URL/api/flags/new_checkout" -H "x-admin-key: $ADMIN_KEY"
```

`GET /api/flags` lists every flag. `GET /api/health` needs no key and returns `{"status":"ok"}` when SQLite answers, or 503 when it does not.

## Tests

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

`npm test` covers stable decisions, rollout bounds, salt isolation, validation messages, the version conflict, route create/update/evaluate, the kill switch, cohort monotonicity when the percentage increases, the error envelope, the evaluate key working on evaluate and being refused by every flag route, the rate limit window, the health check with a reachable and an unreachable database, and demo mode opening the routes, seeding once, and capping the flag count.

CI runs lint, typecheck, tests, and the production build, then builds the Docker image, starts it, and waits for `/api/health`.

## Deploy

I deploy to Render's free plan from `render.yaml`. It describes one Docker web service in demo mode, the health check path, and both keys generated by Render.

1. In the Render dashboard, choose **New** then **Blueprint**.
2. Connect the `releasepilot` repository and pick the `main` branch. Render reads `render.yaml` and lists the `releasepilot` web service on the free plan.
3. Choose **Deploy Blueprint**. Render builds the Dockerfile and routes traffic once `/api/health` returns 200.
4. Open the service URL. The console opens with the seeded flags.

To lock it, I set `DEMO_MODE` to `false` on the service's **Environment** page. The console then asks for `ADMIN_KEY`, which I reveal on that same page next to `EVALUATE_KEY`.

The free plan has no persistent disk, so the SQLite file lives on the container's own filesystem. A redeploy, a restart, or the spin-down after a stretch without traffic starts from an empty database. The first request after a spin-down waits while the instance starts again. I accept both for a public demo; [ADR 005](docs/adr-005-free-plan-storage.md) explains why and what changes to keep data, and [ADR 006](docs/adr-006-public-demo-mode.md) why the live console needs no key.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DEMO_MODE` | no | `false` | `true` opens every route without a key and seeds sample flags. `true` on Render. |
| `ADMIN_KEY` | unless demo | none | Opens every route. At least 24 characters. Render generates it. |
| `EVALUATE_KEY` | no | none | Opens only `POST /api/evaluate`. At least 24 characters. Render generates it. |
| `RELEASEPILOT_DB` | no | `data/releasepilot.db` | SQLite file path. `/app/data/releasepilot.db` in the image. |
| `RATE_LIMIT_PER_MINUTE` | no | `300` | Requests per client address per minute on the flag and evaluate routes. |
| `PORT` | no | `3000` | Port the server listens on. Render sets it. |

To rotate a key, I edit it on the **Environment** page and Render restarts the service with the new value, which on the free plan also clears the data.

## Limits

- In demo mode every visitor is an operator. Anyone can turn a flag off or change its rollout, so the live demo shows the mechanics, not a protected deployment.
- One admin key and one evaluate key. There are no users, organizations, environments, or per-service tokens, so the audit records what changed, not who changed it.
- SQLite is local to one process. On the free plan it is also ephemeral, so the live demo loses its flags and audit on every restart. The rate limit lives in the same process, so a second instance would need a shared store for both. I do not export backups.
- The rate limit trusts the leftmost `X-Forwarded-For` entry from the platform proxy.
- The UI's Content Security Policy allows inline scripts because Next.js inlines its hydration payload; a nonce per request would remove that.
- Subject ids are not stored.

## Decisions

- [ADR 001 Deterministic cohorts](docs/adr-001-deterministic-cohorts.md)
- [ADR 002 Optimistic audit](docs/adr-002-optimistic-audit.md)
- [ADR 003 Separate evaluation credential](docs/adr-003-evaluate-credential.md)
- [ADR 004 Rate limit in process memory](docs/adr-004-process-rate-limit.md)
- [ADR 005 Ephemeral storage on the free plan](docs/adr-005-free-plan-storage.md)
- [ADR 006 Public demo mode](docs/adr-006-public-demo-mode.md)
