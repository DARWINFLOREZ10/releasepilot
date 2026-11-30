export type Flag = {
  key: string;
  description: string;
  enabled: boolean;
  rollout: number;
  version: number;
  updated_at: string;
};

export type FlagSnapshot = { enabled: boolean; rollout: number; version: number; description: string };

export type AuditEntry = {
  id: number;
  action: 'created' | 'updated';
  before: FlagSnapshot | null;
  after: FlagSnapshot;
  occurred_at: string;
};

export type Evaluation = {
  key: string;
  subject: string;
  enabled: boolean;
  bucket: number;
  reason: 'disabled' | 'rollout';
  version: number;
};
