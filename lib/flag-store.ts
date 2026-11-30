import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type FlagRecord = {
  key: string;
  description: string;
  enabled: boolean;
  rollout: number;
  salt: string;
  version: number;
  updated_at: string;
};

export type Flag = Omit<FlagRecord, 'salt'>;
export type FlagSnapshot = Pick<FlagRecord, 'enabled' | 'rollout' | 'version' | 'description'>;

export type AuditEntry = {
  id: number;
  action: 'created' | 'updated';
  before: FlagSnapshot | null;
  after: FlagSnapshot;
  occurred_at: string;
};

export type UpdateResult =
  | { status: 'updated'; flag: FlagRecord }
  | { status: 'not_found' }
  | { status: 'conflict'; currentVersion: number };

const AUDIT_LIMIT = 50;
let instance: DatabaseSync | undefined;

export function databasePath(): string {
  return process.env.RELEASEPILOT_DB || 'data/releasepilot.db';
}

export function closeDatabase(): void {
  instance?.close();
  instance = undefined;
}

function database(): DatabaseSync {
  if (instance) return instance;
  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS flags (
      key TEXT PRIMARY KEY, description TEXT NOT NULL,
      enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
      rollout INTEGER NOT NULL CHECK(rollout BETWEEN 0 AND 100),
      salt TEXT NOT NULL, version INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      flag_key TEXT NOT NULL, action TEXT NOT NULL,
      before_state TEXT, after_state TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audit_by_flag ON audit(flag_key, id);`);
  instance = db;
  return db;
}

export function pingDatabase(): void {
  database().prepare('SELECT 1').get();
}

function toRecord(row: Record<string, unknown>): FlagRecord {
  return {
    key: String(row.key),
    description: String(row.description),
    enabled: Boolean(row.enabled),
    rollout: Number(row.rollout),
    salt: String(row.salt),
    version: Number(row.version),
    updated_at: String(row.updated_at),
  };
}

export function withoutSalt(flag: FlagRecord): Flag {
  const { key, description, enabled, rollout, version, updated_at } = flag;
  return { key, description, enabled, rollout, version, updated_at };
}

// The salt stays out of the audit so the history never reveals how subjects are bucketed.
// Rows written before this rule still hold the full record, so reads go through the same pick.
function snapshot(state: Record<string, unknown>): FlagSnapshot {
  return {
    enabled: Boolean(state.enabled),
    rollout: Number(state.rollout),
    version: Number(state.version),
    description: String(state.description ?? ''),
  };
}

function parseSnapshot(value: unknown): FlagSnapshot | null {
  return typeof value === 'string' ? snapshot(JSON.parse(value)) : null;
}

function transaction<T>(work: (db: DatabaseSync) => T): T {
  const db = database();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function insertAudit(db: DatabaseSync, key: string, action: AuditEntry['action'], before: FlagRecord | null, after: FlagRecord): void {
  db.prepare('INSERT INTO audit(flag_key,action,before_state,after_state,occurred_at) VALUES (?,?,?,?,?)')
    .run(key, action, before ? JSON.stringify(snapshot(before)) : null, JSON.stringify(snapshot(after)), after.updated_at);
}

export function listFlags(): FlagRecord[] {
  return database().prepare('SELECT * FROM flags ORDER BY key').all().map(toRecord);
}

export function getFlag(key: string): FlagRecord | null {
  const row = database().prepare('SELECT * FROM flags WHERE key=?').get(key);
  return row ? toRecord(row) : null;
}

export function createFlag(key: string, description: string): FlagRecord | null {
  return transaction(db => {
    if (getFlag(key)) return null;
    const timestamp = new Date().toISOString();
    db.prepare('INSERT INTO flags VALUES (?,?,?,?,?,?,?)').run(key, description, 0, 0, randomBytes(16).toString('hex'), 1, timestamp);
    const created = getFlag(key)!;
    insertAudit(db, key, 'created', null, created);
    return created;
  });
}

export function updateFlag(key: string, expectedVersion: number, enabled: boolean, rollout: number): UpdateResult {
  return transaction<UpdateResult>(db => {
    const previous = getFlag(key);
    if (!previous) return { status: 'not_found' };
    if (previous.version !== expectedVersion) return { status: 'conflict', currentVersion: previous.version };
    db.prepare('UPDATE flags SET enabled=?,rollout=?,version=version+1,updated_at=? WHERE key=?')
      .run(enabled ? 1 : 0, rollout, new Date().toISOString(), key);
    const current = getFlag(key)!;
    insertAudit(db, key, 'updated', previous, current);
    return { status: 'updated', flag: current };
  });
}

export function auditLog(key: string): AuditEntry[] {
  return database()
    .prepare('SELECT id,action,before_state,after_state,occurred_at FROM audit WHERE flag_key=? ORDER BY id DESC LIMIT ?')
    .all(key, AUDIT_LIMIT)
    .map(row => ({
      id: Number(row.id),
      action: String(row.action) as AuditEntry['action'],
      before: parseSnapshot(row.before_state),
      after: parseSnapshot(row.after_state)!,
      occurred_at: String(row.occurred_at),
    }));
}
