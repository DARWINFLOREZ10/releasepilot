'use client';

import { useCallback, useMemo, useState } from 'react';
import { createClient, RequestError } from './api-client';
import { CreateFlagForm } from './create-flag-form';
import { EvaluatePanel } from './evaluate-panel';
import { FlagList } from './flag-list';
import { errorMessage } from './format';
import { Notice, type NoticeState } from './notice';
import type { Flag } from './types';
import { UnlockPanel } from './unlock-panel';

type Props = { demo: boolean; initialFlags: Flag[] | null };

export function Console({ demo, initialFlags }: Props) {
  const [adminKey, setAdminKey] = useState('');
  const [flags, setFlags] = useState<Flag[] | null>(initialFlags);
  const [loading, setLoading] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [notice, setNotice] = useState<NoticeState>(null);

  const client = useMemo(() => createClient(adminKey), [adminKey]);

  const lock = useCallback(() => {
    setAdminKey('');
    setFlags(null);
    setNotice(null);
  }, []);

  const refresh = useCallback(async (activeClient = client) => {
    setLoading(true);
    try {
      setFlags(await activeClient.listFlags());
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 401) lock();
      setNotice({ tone: 'error', text: errorMessage(failure) });
    } finally {
      setLoading(false);
    }
  }, [client, lock]);

  async function unlock(candidate: string) {
    setLoading(true);
    setUnlockError('');
    try {
      const candidateClient = createClient(candidate);
      setFlags(await candidateClient.listFlags());
      setAdminKey(candidate);
      setNotice(null);
    } catch (failure) {
      setUnlockError(errorMessage(failure));
    } finally {
      setLoading(false);
    }
  }

  async function create(key: string, description: string) {
    const created = await client.createFlag(key, description);
    setFlags(current => [...(current ?? []), created].sort((a, b) => a.key.localeCompare(b.key)));
    setNotice({ tone: 'success', text: `Created ${created.key}. It is off until you turn it on.` });
  }

  async function save(flag: Flag, change: { enabled: boolean; rollout: number }): Promise<boolean> {
    try {
      const updated = await client.updateFlag(flag, change);
      setFlags(current => current?.map(item => (item.key === updated.key ? updated : item)) ?? null);
      setNotice({ tone: 'success', text: `${updated.key} is now v${updated.version}: ${updated.enabled ? `serving ${updated.rollout}%` : 'off'}.` });
      return true;
    } catch (failure) {
      const conflict = failure instanceof RequestError && failure.code === 'version_conflict';
      setNotice({
        tone: 'error',
        text: conflict ? `${flag.key} changed since you loaded it. The latest version is loaded; review it and save again.` : errorMessage(failure),
      });
      if (conflict) await refresh();
      return false;
    }
  }

  const unlocked = demo || adminKey !== '';

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <div>
            <h1>ReleasePilot</h1>
            <p className="muted small">Deterministic rollouts, a kill switch, and an audit row for every change.</p>
          </div>
        </div>
        {demo ? (
          <span className="pill pill-on">Public demo</span>
        ) : unlocked ? (
          <div className="session">
            <span className="pill pill-on">Unlocked</span>
            <button type="button" className="button ghost" onClick={lock}>Lock</button>
          </div>
        ) : (
          <span className="pill">Locked</span>
        )}
      </header>

      <main>
        {unlocked ? (
          <>
            {demo ? (
              <p className="demo-banner">
                Anyone can create and change flags here. Every visitor shares the same data, and it resets when the server restarts.
              </p>
            ) : null}
            <Notice notice={notice} />
            <div className="layout">
              <FlagList client={client} flags={flags} loading={loading} onRefresh={() => refresh()} onSave={save} />
              <aside className="side">
                <CreateFlagForm onCreate={create} />
                <EvaluatePanel client={client} flags={flags ?? []} />
              </aside>
            </div>
          </>
        ) : (
          <UnlockPanel busy={loading} error={unlockError} onUnlock={unlock} />
        )}
      </main>

      <footer className="page-foot muted small">
        ReleasePilot · Next.js, TypeScript, SQLite · <a href="https://github.com/DARWINFLOREZ10/releasepilot">source</a> · <a href="/api/health">health</a>
      </footer>
    </div>
  );
}
