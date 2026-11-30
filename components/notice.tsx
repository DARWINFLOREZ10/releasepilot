export type NoticeState = { tone: 'info' | 'success' | 'error'; text: string } | null;

export function Notice({ notice }: { notice: NoticeState }) {
  return (
    <p role="status" aria-live="polite" className={`notice ${notice ? `notice-${notice.tone}` : ''}`}>
      {notice?.text}
    </p>
  );
}
