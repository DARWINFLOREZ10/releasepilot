'use client';

import { useState } from 'react';
import type { Client } from './api-client';
import { AuditTrail } from './audit-trail';
import { KillSwitch } from './kill-switch';
import { LocalTime } from './local-time';
import type { Flag } from './types';

type Props = {
  client: Client;
  flag: Flag;
  onSave: (flag: Flag, change: { enabled: boolean; rollout: number }) => Promise<boolean>;
};

export function FlagCard({ client, flag, onSave }: Props) {
  const [draft, setDraft] = useState(flag.rollout);
  const [savedRollout, setSavedRollout] = useState(flag.rollout);
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // A reload from the server replaces the draft only when the stored rollout itself moved.
  if (flag.rollout !== savedRollout) {
    setSavedRollout(flag.rollout);
    setDraft(flag.rollout);
  }

  async function save(change: { enabled: boolean; rollout: number }) {
    setBusy(true);
    await onSave(flag, change);
    setBusy(false);
  }

  const dirty = draft !== flag.rollout;
  const sliderId = `rollout-${flag.key}`;

  return (
    <article className={`flag ${flag.enabled ? 'flag-on' : ''}`}>
      <header className="flag-head">
        <div className="flag-title">
          <h3>{flag.key}</h3>
          <p className="muted">{flag.description || 'No description'}</p>
        </div>
        <KillSwitch flagKey={flag.key} enabled={flag.enabled} busy={busy} onToggle={() => save({ enabled: !flag.enabled, rollout: flag.rollout })} />
      </header>

      <div className="rollout">
        <div className="rollout-head">
          <label htmlFor={sliderId}>Rollout</label>
          <output htmlFor={sliderId} className={dirty ? 'pending' : ''}>{draft}%</output>
        </div>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={100}
          step={1}
          value={draft}
          disabled={busy}
          style={{ '--fill': `${draft}%` } as React.CSSProperties}
          onChange={event => setDraft(Number(event.target.value))}
        />
        <div className="rollout-actions">
          {dirty ? (
            <>
              <span className="muted small">Saved at {flag.rollout}%{!flag.enabled ? ', flag is off' : ''}</span>
              <button type="button" className="button ghost" disabled={busy} onClick={() => setDraft(flag.rollout)}>Reset</button>
              <button type="button" className="button primary" disabled={busy} onClick={() => save({ enabled: flag.enabled, rollout: draft })}>
                {busy ? 'Saving…' : 'Save rollout'}
              </button>
            </>
          ) : (
            <span className="muted small">{flag.enabled ? `Serving ${flag.rollout}% of subjects` : 'Kill switch is off; every subject gets false'}</span>
          )}
        </div>
      </div>

      <footer className="flag-foot">
        <span className="muted small">v{flag.version} · updated <LocalTime iso={flag.updated_at} /></span>
        <button type="button" className="button link" aria-expanded={showHistory} onClick={() => setShowHistory(open => !open)}>
          {showHistory ? 'Hide history' : 'History'}
        </button>
      </footer>
      {showHistory ? <AuditTrail client={client} flagKey={flag.key} version={flag.version} /> : null}
    </article>
  );
}
