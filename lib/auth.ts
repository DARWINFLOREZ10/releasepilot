import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from './http';

export const MIN_KEY_LENGTH = 24;

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

// Hashing both sides first gives timingSafeEqual equal-length inputs, so the
// comparison time does not reveal the configured key's length either.
export function matchesSecret(presented: string | null, configured: string | undefined): boolean {
  if (!configured || configured.length < MIN_KEY_LENGTH || !presented) return false;
  return timingSafeEqual(digest(presented), digest(configured));
}

export function requireAdmin(request: Request): void {
  if (!matchesSecret(request.headers.get('x-admin-key'), process.env.ADMIN_KEY)) {
    throw new ApiError(401, 'unauthorized', 'A valid x-admin-key header is required');
  }
}
