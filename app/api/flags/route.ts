import { createFlagResponse, listFlagsResponse } from '@/lib/handlers';

export const runtime = 'nodejs';

export function GET(request: Request) {
  return listFlagsResponse(request);
}

export function POST(request: Request) {
  return createFlagResponse(request);
}
