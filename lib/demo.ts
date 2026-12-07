import { createFlag, listFlags, updateFlag } from './flag-store';
import { ApiError } from './http';

export const DEMO_FLAG_LIMIT = 50;

type SeedFlag = { key: string; description: string; steps: { enabled: boolean; rollout: number }[] };

// Each step is a real audited update, so the seeded flags arrive with a history to read.
const SEED: SeedFlag[] = [
  {
    key: 'new_checkout',
    description: 'Gradual release of the redesigned checkout',
    steps: [{ enabled: true, rollout: 10 }, { enabled: true, rollout: 25 }, { enabled: true, rollout: 40 }],
  },
  { key: 'search_ranking_v2', description: 'Rewritten search ranking', steps: [{ enabled: true, rollout: 100 }] },
  {
    key: 'annual_pricing',
    description: 'Annual plan on the pricing page',
    steps: [{ enabled: true, rollout: 15 }, { enabled: false, rollout: 15 }],
  },
  { key: 'mobile_onboarding', description: 'Shorter onboarding on mobile', steps: [{ enabled: true, rollout: 5 }] },
];

let seeded = false;

export function isDemo(): boolean {
  return process.env.DEMO_MODE === 'true';
}

export function seedDemoFlags(): void {
  if (seeded) return;
  seeded = true;
  if (listFlags().length > 0) return;
  for (const flag of SEED) {
    if (!createFlag(flag.key, flag.description)) continue;
    flag.steps.forEach((step, index) => updateFlag(flag.key, index + 1, step.enabled, step.rollout));
  }
}

export function resetDemoSeed(): void {
  seeded = false;
}

// Visitors share one database, so the cap keeps a script from filling the disk.
export function requireRoomForFlag(): void {
  if (listFlags().length >= DEMO_FLAG_LIMIT) {
    throw new ApiError(409, 'limit_reached', `The public demo holds at most ${DEMO_FLAG_LIMIT} flags`);
  }
}
