'use client';

import { useSyncExternalStore } from 'react';
import { formatTime } from './format';

const subscribe = () => () => {};

// The server renders in its own timezone and locale, the browser in the visitor's.
// Hydration uses the server snapshot, so both first renders print the same UTC text
// and the local time replaces it right after.
export function LocalTime({ iso }: { iso: string }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return <time dateTime={iso}>{hydrated ? formatTime(iso) : `${iso.slice(0, 16).replace('T', ' ')} UTC`}</time>;
}
