/**
 * AI Brain (Phase 2) — teach the judge what quality means in this server,
 * pick the AI provider (platform default or bring-your-own-key), and coach
 * it by clicking 👍/👎 on real judgments.
 */

import { db, getServerBrain, listRecentJudgments } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { relativeTime } from '@/lib/display';
import { BrainForm } from './BrainForm';
import { TeachButtons } from './TeachButtons';
import { saveBrain, teachVerdict } from './actions';

export const dynamic = 'force-dynamic';

export default async function BrainPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);
  const [{ brain, examples }, judgments] = await Promise.all([
    getServerBrain(db, access.server.id),
    listRecentJudgments(db, access.server.id, 50),
  ]);

  return (
    <main className="page" style={{ maxWidth: 900 }}>
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />

      <div style={{ marginBottom: 20 }}>
        <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>AI Brain</h2>
        <p style={{ color: 'var(--text-2)', marginTop: 6, maxWidth: 640, lineHeight: 1.55 }}>
          The AI judge reads substantial messages and scores their quality for <b>this</b> community.
          Tell it what you value, and coach it below by reacting to its judgments — every click
          becomes part of your server&apos;s permanent brain.
        </p>
      </div>

      <BrainForm
        serverId={params.serverId}
        initial={{
          about: brain.about,
          values: Array.isArray(brain.values) ? (brain.values as string[]) : [],
          neverRewarded: brain.neverRewarded,
          knowledge: brain.knowledge,
          provider: brain.aiProvider,
          model: brain.aiModel ?? '',
          baseUrl: brain.aiBaseUrl ?? '',
        }}
        hasStoredKey={Boolean(brain.aiApiKeyEnc)}
        save={saveBrain}
      />

      <section className="card" style={{ marginTop: 20 }}>
        <div className="row-between" style={{ marginBottom: 4 }}>
          <div className="eyebrow">Recent judgments</div>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
            brain v{brain.version} · {examples.length} taught example{examples.length === 1 ? '' : 's'}
          </span>
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: '0 0 14px', lineHeight: 1.5 }}>
          👍 = deserved a higher score · 👎 = deserved lower. ~20 clicks and the judge scores like you would.
        </p>

        {judgments.length === 0 ? (
          <div style={{ color: 'var(--text-2)', fontSize: 13.5, padding: '18px 0', lineHeight: 1.6 }}>
            No AI judgments yet. They appear here automatically once the judge is active and members
            post substantial messages.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {judgments.map((j) => (
              <div key={`${j.contentHash}-${j.model}-${j.createdAt.getTime()}`}
                style={{ display: 'flex', gap: 14, padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--surface-2)', border: '1px solid var(--border)', alignItems: 'flex-start' }}>
                <span className="mono" style={{
                  fontSize: 16, fontWeight: 700, flex: 'none', width: 38, textAlign: 'center',
                  color: j.score >= 60 ? 'var(--good)' : j.score >= 30 ? 'var(--text-2)' : 'var(--bad)',
                }}>{Math.round(j.score)}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.45, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                    {j.excerpt ?? <i style={{ color: 'var(--text-3)' }}>(message no longer stored)</i>}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 5 }}>
                    “{j.reason}” · {j.model} · {relativeTime(j.createdAt)}
                  </div>
                </div>
                {j.excerpt && (
                  <TeachButtons serverId={params.serverId} contentHash={j.contentHash} teach={teachVerdict} />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
