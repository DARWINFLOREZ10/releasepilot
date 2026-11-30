import { evaluateResponse } from '@/lib/handlers';

export const runtime = 'nodejs';

export function POST(request: Request) {
  return evaluateResponse(request);
}
