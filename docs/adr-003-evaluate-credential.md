# ADR 003 Separate evaluation credential

## Context

The evaluate route was protected by `ADMIN_KEY`. Any service that only needs a decision for a subject had to hold the key that can also create flags, open a rollout to 100%, or turn the kill switch off. Leaking it from an application server would hand over the whole control plane.

## Decision

I add `EVALUATE_KEY`, sent as `x-evaluate-key`. It is accepted only by `POST /api/evaluate`. Every flag route still requires `x-admin-key`, and `ADMIN_KEY` keeps working on evaluate so the operator UI does not need a second secret. I keep the two headers distinct, so the evaluate key sent as `x-admin-key` is refused.

Both keys are compared in constant time. I hash the presented and the configured value with SHA-256 before `timingSafeEqual`, so the comparison does not leak the configured length either. A configured key shorter than 24 characters is treated as unset and nothing matches it.

## Consequences

A leaked evaluate key exposes decisions and bucket numbers, not flag state or history. It does not limit which flags a caller can evaluate, and rotation still means changing an environment variable and restarting. Per-service tokens with scopes, expiry, and an issuer would need a token table and an identity provider, which I keep out of a single-file deployment.
