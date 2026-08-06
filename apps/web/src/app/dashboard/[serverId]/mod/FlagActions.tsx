'use client';

import { useState, useTransition } from 'react';
import { reviewFlag } from './actions';

/** Confirm / dismiss buttons for a pending flag. */
export function FlagActions({ serverId, flagId }: { serverId: string; flagId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const review = (status: 'confirmed' | 'dismissed') =>
    start(async () => {
      setError(null);
      // A failed review used to look identical to a successful one — the row
      // just didn't change. Surface it instead of leaving the mod guessing.
      const res = await reviewFlag(serverId, flagId, status);
      if (res?.error) setError(res.error);
    });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-danger" disabled={pending} onClick={() => review('confirmed')}>
          Confirm
        </button>
        <button className="btn btn-ghost" disabled={pending} onClick={() => review('dismissed')}>
          Dismiss
        </button>
      </div>
      {error && (
        <p role="alert" style={{ color: 'var(--danger, #e5484d)', fontSize: 13, margin: 0 }}>
          {error}
        </p>
      )}
    </div>
  );
}
