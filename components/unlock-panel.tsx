'use client';

import { useState } from 'react';

type Props = { busy: boolean; error: string; onUnlock: (adminKey: string) => void };

export function UnlockPanel({ busy, error, onUnlock }: Props) {
  const [value, setValue] = useState('');

  return (
    <section className="card unlock" aria-labelledby="unlock-title">
      <h2 id="unlock-title">Unlock the console</h2>
      <p className="muted">
        The admin key stays in this tab&apos;s memory and is sent only to this server as <code>x-admin-key</code>.
        Closing the tab forgets it.
      </p>
      <form
        className="unlock-form"
        onSubmit={event => {
          event.preventDefault();
          if (value) onUnlock(value);
        }}
      >
        <label className="field">
          <span>Admin key</span>
          <input type="password" autoComplete="off" spellCheck={false} value={value} onChange={event => setValue(event.target.value)} required />
        </label>
        <button type="submit" className="button primary" disabled={busy || !value}>
          {busy ? 'Checking…' : 'Unlock'}
        </button>
      </form>
      {error ? <p role="alert" className="field-error">{error}</p> : null}
    </section>
  );
}
