'use client';

import { useEffect, useState } from 'react';
import type { Client } from './api-client';
import { errorMessage, formatTime } from './format';
import type { AuditEntry } from './types';

function describe(entry: AuditEntry): string[] {
  if (!entry.before) return ['Created, off at 0%'];
  const changes: string[] = [];
  if (entry.before.enabled !== entry.after.enabled) changes.push(entry.after.enabled ? 'Turned on' : 'Turned off');
  if (entry.before.rollout !== entry.after.rollout) changes.push(`Rollout ${entry.before.rollout}% → ${entry.after.rollout}%`);
  return changes.length ? changes : ['Saved without changes'];
}

type Props = { client: Client; flagKey: string; version: number };

export function AuditTrail({ client, flagKey, version }: Props) {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    client.readAudit(flagKey).then(
      audit => { if (current) { setEntries(audit); setError(''); } },
      failure => { if (current) setError(errorMessage(failure)); },
    );
    return () => { current = false; };
  }, [client, flagKey, version]);

  if (error) return <p role="alert" className="field-error">{error}</p>;
  if (!entries) return <p className="muted small">Loading history…</p>;

  return (
    <ol className="audit" aria-label={`History of ${flagKey}`}>
      {entries.map(entry => (
        <li key={entry.id}>
          <span className="audit-version">v{entry.after.version}</span>
          <span className="audit-change">{describe(entry).join(' · ')}</span>
          <time dateTime={entry.occurred_at}>{formatTime(entry.occurred_at)}</time>
        </li>
      ))}
    </ol>
  );
}
