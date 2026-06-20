'use client';

import { useTransition } from 'react';
import { reviewFlag } from './actions';

/** Confirm / dismiss buttons for a pending flag. */
export function FlagActions({ serverId, flagId }: { serverId: string; flagId: string }) {
  const [pending, start] = useTransition();
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <button
        className="btn btn-danger"
        disabled={pending}
        onClick={() => start(async () => { await reviewFlag(serverId, flagId, 'confirmed'); })}
      >
        Confirm
      </button>
      <button
        className="btn btn-ghost"
        disabled={pending}
        onClick={() => start(async () => { await reviewFlag(serverId, flagId, 'dismissed'); })}
      >
        Dismiss
      </button>
    </div>
  );
}
