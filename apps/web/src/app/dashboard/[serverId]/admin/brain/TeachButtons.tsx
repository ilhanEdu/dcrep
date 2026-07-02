'use client';

import { useState, useTransition } from 'react';

/** 👍/👎 on a judged message — each click becomes a permanent brain example. */
export function TeachButtons({
  serverId,
  contentHash,
  teach,
}: {
  serverId: string;
  contentHash: string;
  teach: (
    serverId: string,
    contentHash: string,
    verdict: 'great' | 'junk',
    note?: string,
  ) => Promise<{ error?: string }>;
}) {
  const [done, setDone] = useState<'great' | 'junk' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const click = (verdict: 'great' | 'junk') =>
    start(async () => {
      setError(null);
      const res = await teach(serverId, contentHash, verdict);
      if (res.error) setError(res.error);
      else setDone(verdict);
    });

  if (done) {
    return (
      <span style={{ fontSize: 12, color: 'var(--good)', whiteSpace: 'nowrap' }}>
        ✓ taught ({done === 'great' ? 'deserved more' : 'deserved less'})
      </span>
    );
  }
  return (
    <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <button className="chip chip-muted" style={{ cursor: 'pointer' }} disabled={busy}
        title="Deserved more" onClick={() => click('great')}>👍</button>
      <button className="chip chip-muted" style={{ cursor: 'pointer' }} disabled={busy}
        title="Deserved less" onClick={() => click('junk')}>👎</button>
      {error && <span style={{ fontSize: 11.5, color: 'var(--bad)' }}>{error}</span>}
    </span>
  );
}
