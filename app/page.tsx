import { Console } from '@/components/console';
import { isDemo, seedDemoFlags } from '@/lib/demo';
import { listFlags, withoutSalt } from '@/lib/flag-store';

// Read at request time so the same image serves a locked or a public console
// depending on the environment it runs in.
export const dynamic = 'force-dynamic';

export default function Page() {
  if (!isDemo()) return <Console demo={false} initialFlags={null} />;
  seedDemoFlags();
  return <Console demo initialFlags={listFlags().map(withoutSalt)} />;
}
