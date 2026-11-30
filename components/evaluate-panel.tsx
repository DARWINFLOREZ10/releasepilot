'use client';

import { useState } from 'react';
import type { Client } from './api-client';
import { errorMessage } from './format';
import type { Evaluation, Flag } from './types';

const BUCKETS = 10_000;

type Props = { client: Client; flags: Flag[] };

export function EvaluatePanel({ client, flags }: Props) {
  const [selected, setSelected] = useState('');
  const [subject, setSubject] = useState('account-42');
  const [result, setResult] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const flagKey = flags.some(flag => flag.key === selected) ? selected : flags[0]?.key ?? '';
  const flag = flags.find(candidate => candidate.key === result?.key);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setResult(await client.evaluate(flagKey, subject));
    } catch (failure) {
      setResult(null);
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="evaluate-title">
      <h2 id="evaluate-title">Test a decision</h2>
      <p className="muted">The same subject keeps its bucket, so raising the rollout never removes it.</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Flag</span>
          <select value={flagKey} onChange={event => setSelected(event.target.value)} disabled={!flags.length}>
            {flags.length ? flags.map(item => <option key={item.key} value={item.key}>{item.key}</option>) : <option value="">No flags yet</option>}
          </select>
        </label>
        <label className="field">
          <span>Subject ID</span>
          <input required maxLength={200} spellCheck={false} value={subject} onChange={event => setSubject(event.target.value)} />
        </label>
        <button type="submit" className="button primary" disabled={busy || !flagKey}>
          {busy ? 'Evaluating…' : 'Evaluate'}
        </button>
      </form>
      {error ? <p role="alert" className="field-error">{error}</p> : null}
      {result ? <Decision result={result} rollout={flag?.rollout ?? 0} /> : null}
    </section>
  );
}

function Decision({ result, rollout }: { result: Evaluation; rollout: number }) {
  const threshold = rollout * (BUCKETS / 100);
  return (
    <div className={`decision ${result.enabled ? 'decision-on' : ''}`} aria-live="polite">
      <div className="decision-head">
        <strong>{result.enabled ? 'true' : 'false'}</strong>
        <span className="muted small">{result.key} v{result.version} · {result.subject}</span>
      </div>
      {result.reason === 'disabled' ? (
        <p className="muted small">The kill switch is off, so the bucket is not computed.</p>
      ) : (
        <>
          <div className="meter" role="img" aria-label={`Bucket ${result.bucket} against threshold ${threshold}`}>
            <span className="meter-fill" style={{ width: `${rollout}%` }} />
            <span className="meter-mark" style={{ left: `${(result.bucket / BUCKETS) * 100}%` }} />
          </div>
          <p className="muted small">
            Bucket {result.bucket.toLocaleString()} of {BUCKETS.toLocaleString()} · included below {threshold.toLocaleString()}
          </p>
        </>
      )}
    </div>
  );
}
