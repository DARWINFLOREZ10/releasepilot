# ADR 006 Public demo mode

## Context

The live deployment exists so that people who read the repository can try the system. With the admin key required, a visitor saw only the unlock screen, and the key is not something I can hand out in a README.

## Decision

I add `DEMO_MODE`. When it is `true`, the flag and evaluate routes skip the key check, and the page renders the console already open with the current flags. An empty database is seeded with four flags whose history comes from real audited updates. The rate limit still applies to every visitor, and creation stops at 50 flags with `limit_reached`.

The switch is read at request time, so the same image serves a locked or a public console depending on its environment. The live Render service sets it to `true`. Every other default keeps it off, and with it off nothing about authentication changes.

## Consequences

Anyone can change any flag on the live demo, including turning one off that another visitor is looking at. That is acceptable because the data is shared, synthetic, and reset on every restart of the free instance. The demo shows cohorts, the kill switch, version conflicts, and the audit trail working; it does not show the key checks, which the tests and a local run with `DEMO_MODE` off cover. Running real flags means turning the switch off, which puts `ADMIN_KEY` and `EVALUATE_KEY` back in front of every route.
