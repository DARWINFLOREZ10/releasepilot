# ADR 005 Ephemeral storage on the free plan

## Context

I host the live demo on Render's free plan. That plan has no persistent disk, its filesystem is rebuilt on every deploy and restart, and the instance spins down after a stretch without traffic. ReleasePilot keeps its state in one SQLite file.

## Decision

I keep SQLite and let the file live on the container's filesystem at `/app/data/releasepilot.db`. I do not add a hosted database for the demo. The image, the entrypoint, and the health check stay the same as for a paid instance with a disk mounted at `/app/data`.

## Consequences

Flags and the audit trail on the live demo last until the next deploy, restart, or spin-down, and the first request after a spin-down waits for the instance to start. Nothing else about the behaviour changes: cohorts, the kill switch, version conflicts, and the transactional audit work the same within one run.

To keep data, I would change the plan to `starter` and add a disk named `releasepilot-data` mounted at `/app/data` in `render.yaml`. The entrypoint already hands a root-owned mount to the `node` user, so no code changes. Moving to a hosted database instead would replace the store module and the transaction code, which I would only do together with running more than one instance.
