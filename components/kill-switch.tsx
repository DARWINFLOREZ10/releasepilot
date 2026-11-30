type Props = { flagKey: string; enabled: boolean; busy: boolean; onToggle: () => void };

export function KillSwitch({ flagKey, enabled, busy, onToggle }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`Serve ${flagKey}`}
      className={`switch ${enabled ? 'switch-on' : ''}`}
      disabled={busy}
      onClick={onToggle}
    >
      <span className="switch-track"><span className="switch-thumb" /></span>
      <span className="switch-label">{enabled ? 'Serving' : 'Off'}</span>
    </button>
  );
}
