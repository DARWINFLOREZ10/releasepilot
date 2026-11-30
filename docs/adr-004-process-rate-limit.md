# ADR 004 Rate limit in process memory

## Context

Once the service is public, anyone can send guesses for `x-admin-key` or flood the evaluate route. The keys are long enough that guessing is not practical, but nothing stopped a single client from spending the database's write lock or the process's CPU.

## Decision

I count requests per client address in a fixed one-minute window held in a `Map` inside the process. The default budget is 300 requests per minute, changeable with `RATE_LIMIT_PER_MINUTE`. The check runs before the key comparison, so failed guesses spend the same budget as real calls. A refused request returns 429 with `Retry-After` in the usual error envelope. `/api/health` is not limited, so the platform's probe never competes with clients.

The client address is the leftmost `X-Forwarded-For` entry, which is the address the platform proxy received the connection from. Expired windows are swept once the map holds 10,000 addresses.

## Consequences

The limit is only correct for one process. Two instances would each allow the full budget, and a restart forgets every window. That matches the rest of the design, since SQLite already pins ReleasePilot to one instance. Behind a proxy that does not overwrite `X-Forwarded-For`, a client can forge the header to get a fresh window; that buys more attempts, not access. A shared limit would need Redis or the edge provider's limiter, and I would move to it together with moving off SQLite.
