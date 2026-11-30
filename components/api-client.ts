import type { AuditEntry, Evaluation, Flag } from './types';

export class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call<T>(adminKey: string, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      cache: 'no-store',
      headers: { 'content-type': 'application/json', 'x-admin-key': adminKey },
    });
  } catch {
    throw new RequestError(0, 'network', 'The server could not be reached');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new RequestError(response.status, body?.error?.code ?? 'unknown', body?.error?.message ?? `Request failed with ${response.status}`);
  }
  return body as T;
}

const flagPath = (key: string) => `/api/flags/${encodeURIComponent(key)}`;

export function createClient(adminKey: string) {
  return {
    listFlags: () => call<Flag[]>(adminKey, '/api/flags'),
    createFlag: (key: string, description: string) =>
      call<Flag>(adminKey, '/api/flags', { method: 'POST', body: JSON.stringify({ key, description }) }),
    updateFlag: (flag: Flag, change: { enabled: boolean; rollout: number }) =>
      call<Flag>(adminKey, flagPath(flag.key), { method: 'PATCH', body: JSON.stringify({ version: flag.version, ...change }) }),
    readAudit: async (key: string) => (await call<{ audit: AuditEntry[] }>(adminKey, flagPath(key))).audit,
    evaluate: (key: string, subject: string) =>
      call<Evaluation>(adminKey, '/api/evaluate', { method: 'POST', body: JSON.stringify({ key, subject }) }),
  };
}

export type Client = ReturnType<typeof createClient>;
