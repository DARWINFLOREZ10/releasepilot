import { ApiError } from './http';

const WINDOW_MS = 60_000;
const DEFAULT_PER_MINUTE = 300;
const SWEEP_THRESHOLD = 10_000;

type Window = { count: number; resetAt: number };
export type Verdict = { allowed: boolean; retryAfterSeconds: number };

// Counters live in this process only. Two instances each allow the full budget,
// and a restart forgets every window; ADR 004 explains why I accept that.
const windows = new Map<string, Window>();

export function limitPerMinute(): number {
  const configured = Number(process.env.RATE_LIMIT_PER_MINUTE);
  return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_PER_MINUTE;
}

// The leftmost X-Forwarded-For entry is the client the platform proxy saw. Outside
// a proxy a caller can forge it, which only buys them a fresh window, not access.
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function sweep(now: number): void {
  if (windows.size < SWEEP_THRESHOLD) return;
  for (const [address, window] of windows) {
    if (window.resetAt <= now) windows.delete(address);
  }
}

export function consume(address: string, now = Date.now()): Verdict {
  sweep(now);
  let window = windows.get(address);
  if (!window || window.resetAt <= now) {
    window = { count: 0, resetAt: now + WINDOW_MS };
    windows.set(address, window);
  }
  window.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((window.resetAt - now) / 1000));
  return { allowed: window.count <= limitPerMinute(), retryAfterSeconds };
}

export function resetRateLimits(): void {
  windows.clear();
}

export function throttle(request: Request): void {
  const verdict = consume(clientAddress(request));
  if (!verdict.allowed) {
    throw new ApiError(429, 'rate_limited', 'Too many requests; retry after the window resets', {
      'retry-after': String(verdict.retryAfterSeconds),
    });
  }
}
