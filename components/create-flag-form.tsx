'use client';

import { useState } from 'react';
import { errorMessage } from './format';

type Props = { onCreate: (key: string, description: string) => Promise<void> };

export function CreateFlagForm({ onCreate }: Props) {
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      await onCreate(key, description);
      setKey('');
      setDescription('');
      // Resetting clears the browser's "user touched" state, so the emptied
      // required key is not painted as invalid right after a successful create.
      form.reset();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="create-title">
      <h2 id="create-title">New flag</h2>
      <p className="muted">Flags start off at 0%. Turning one on is a separate, audited change.</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Key</span>
          <input
            required
            pattern="[a-z][a-z0-9_\-]{2,63}"
            title="Start with a lowercase letter; 3 to 64 of a-z, 0-9, _ or -"
            placeholder="new_checkout"
            spellCheck={false}
            value={key}
            onChange={event => setKey(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Purpose</span>
          <input maxLength={200} placeholder="Gradual release of the checkout flow" value={description} onChange={event => setDescription(event.target.value)} />
        </label>
        {error ? <p role="alert" className="field-error">{error}</p> : null}
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Creating…' : 'Create flag'}
        </button>
      </form>
    </section>
  );
}
