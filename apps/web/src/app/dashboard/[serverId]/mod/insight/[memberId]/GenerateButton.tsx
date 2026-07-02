'use client';

import { useState, useTransition } from 'react';

export function GenerateButton({
  serverId,
  memberId,
  hasReport,
  generate,
}: {
  serverId: string;
  memberId: string;
  hasReport: boolean;
  generate: (serverId: string, memberId: string) => Promise<{ error?: string }>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const run = () =>
    start(async () => {
      setError(null);
      const res = await generate(serverId, memberId);
      if (res.error) setError(res.error);
      else window.location.reload();
    });

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <button className="btn btn-primary" disabled={busy} onClick={run} style={{ padding: '10px 22px' }}>
        {busy ? 'Analyzing… (takes ~10s)' : hasReport ? 'Regenerate insight' : '✨ Generate AI insight'}
      </button>
      {error && <span style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</span>}
    </div>
  );
}
