'use client';

import { useTransition } from 'react';

/** A switch that calls an async action and reflects pending state. */
export function Toggle({
  checked,
  onToggle,
  label,
  hint,
}: {
  checked: boolean;
  onToggle: (next: boolean) => Promise<void> | void;
  label: string;
  hint?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="row-between" style={{ padding: '12px 0' }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{label}</div>
        {hint && <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 2 }}>{hint}</div>}
      </div>
      <button
        role="switch"
        aria-checked={checked}
        disabled={pending}
        onClick={() => start(async () => { await onToggle(!checked); })}
        style={{
          width: 44, height: 26, borderRadius: 999, border: 'none', cursor: pending ? 'wait' : 'pointer', flex: 'none',
          background: checked ? 'var(--accent)' : 'var(--surface-3)', position: 'relative', transition: 'background .15s ease',
        }}
      >
        <span
          style={{
            position: 'absolute', top: 3, left: checked ? 21 : 3, width: 20, height: 20, borderRadius: '50%',
            background: '#fff', transition: 'left .15s ease',
          }}
        />
      </button>
    </div>
  );
}
