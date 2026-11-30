import type { Client } from './api-client';
import { FlagCard } from './flag-card';
import type { Flag } from './types';

type Props = {
  client: Client;
  flags: Flag[] | null;
  loading: boolean;
  onRefresh: () => void;
  onSave: (flag: Flag, change: { enabled: boolean; rollout: number }) => Promise<boolean>;
};

export function FlagList({ client, flags, loading, onRefresh, onSave }: Props) {
  const live = flags?.filter(flag => flag.enabled).length ?? 0;

  return (
    <section aria-labelledby="flags-title" className="flags">
      <div className="section-head">
        <div>
          <h2 id="flags-title">Flags</h2>
          <p className="muted small">
            {flags ? `${flags.length} total · ${live} serving` : 'Loading…'}
          </p>
        </div>
        <button type="button" className="button ghost" onClick={onRefresh} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {flags === null ? (
        <div className="flag-grid" aria-busy="true">
          <div className="flag skeleton" />
          <div className="flag skeleton" />
        </div>
      ) : flags.length === 0 ? (
        <div className="empty">
          <p>No flags yet.</p>
          <p className="muted small">Create one to start a rollout. It begins off at 0%.</p>
        </div>
      ) : (
        <div className="flag-grid">
          {flags.map(flag => <FlagCard key={flag.key} client={client} flag={flag} onSave={onSave} />)}
        </div>
      )}
    </section>
  );
}
