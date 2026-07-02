/**
 * AI Brain (Phase 2) — teach the judge what quality means in this server,
 * pick the AI provider (platform default or bring-your-own-key), and coach
 * it by clicking 👍/👎 on real judgments.
 */

import { brainAgreementStats, db, getServerBrain, listRecentJudgments, monthlyAiJudgmentCount } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { relativeTime } from '@/lib/display';
import { BrainForm } from './BrainForm';
import { TeachButtons } from './TeachButtons';
import { ShareBrain } from './ShareBrain';
import { BlendToggle } from './BlendToggle';
import { adoptBrainCode, saveBrain, setBlend, teachVerdict } from './actions';

export const dynamic = 'force-dynamic';

const MONTHLY_BUDGET = Number(process.env.AI_JUDGE_MONTHLY_BUDGET) || 10_000;

export default async function BrainPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);
  const [{ brain, examples }, judgments, usedThisMonth, agreement] = await Promise.all([
    getServerBrain(db, access.server.id, 100),
    listRecentJudgments(db, access.server.id, 50),
    monthlyAiJudgmentCount(db, access.server.id),
    brainAgreementStats(db, access.server.id),
  ]);
  const manualCount = examples.filter((e) => e.source === 'manual').length;

  const byok = brain.aiProvider !== 'platform' && Boolean(brain.aiApiKeyEnc);
  const budgetPct = Math.min(100, Math.round((usedThisMonth / MONTHLY_BUDGET) * 100));

  const shareCode =
    'dcrep-brain:' +
    Buffer.from(
      JSON.stringify({
        v: 1,
        about: brain.about,
        values: Array.isArray(brain.values) ? brain.values : [],
        neverRewarded: brain.neverRewarded,
        knowledge: brain.knowledge,
        examples: examples
          .filter((e) => e.source === 'manual')
          .slice(0, 20)
          .map((e) => ({ contentExcerpt: e.contentExcerpt, verdict: e.verdict, adminNote: e.adminNote })),
      }),
      'utf8',
    ).toString('base64url');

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

      <section className="card" style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row-between">
          <div className="eyebrow">AI usage · this month</div>
          <span className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
            {byok
              ? `${usedThisMonth.toLocaleString()} judgments · your own key (no cap)`
              : `${usedThisMonth.toLocaleString()} / ${MONTHLY_BUDGET.toLocaleString()}`}
          </span>
        </div>
        {!byok && (
          <div style={{ height: 8, borderRadius: 4, background: 'var(--surface-2)', border: '1px solid var(--border)', overflow: 'hidden' }}>
            <div style={{
              width: `${budgetPct}%`, height: '100%', borderRadius: 4,
              background: budgetPct >= 90 ? 'var(--bad)' : budgetPct >= 70 ? 'var(--warn, #e0913a)' : 'var(--good)',
            }} />
          </div>
        )}
        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0, lineHeight: 1.5 }}>
          {byok
            ? 'Judgments run on the API key you provided — dcRep never caps them.'
            : 'When the monthly budget runs out, scoring falls back to the built-in rules until it resets. Bring your own key below for uncapped judging (free-tier providers work).'}
        </p>
      </section>

      <BlendToggle
        serverId={params.serverId}
        enabled={brain.blendEnabled}
        manualExamples={manualCount}
        compared={agreement.compared}
        agreed={agreement.agreed}
        gate={{ minExamples: 10, minCompared: 5, minAgreement: 0.75 }}
        setBlend={setBlend}
      />

      <div style={{ height: 20 }} />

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

      <ShareBrain serverId={params.serverId} shareCode={shareCode} adopt={adoptBrainCode} />
    </main>
  );
}
