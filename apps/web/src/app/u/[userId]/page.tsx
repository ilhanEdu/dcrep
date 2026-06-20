/**
 * Public member profile (§5.3) — /u/{discordUserId}.
 *
 * Avatar, tier, score, Q/V/I/C breakdown, 30-day chart, archetype, badges,
 * best contributions, and endorsements for the member's primary dcRep server
 * (?server=<id> to view another). Opted-out members render a privacy notice.
 */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SNOWFLAKE_RE, type Archetype, type Badge, type Tier } from '@dcrep/shared';
import { nextTier, tierForScore } from '@dcrep/scoring';
import { loadProfile } from '../../../lib/data/profile';
import { TierChip } from '../../../components/ui/TierChip';
import { ScoreBreakdown } from '../../../components/ui/ScoreBreakdown';
import { Sparkline } from '../../../components/ui/Sparkline';
import {
  ARCHETYPE_META,
  BADGE_META,
  avatarStyle,
  contributionTypeColor,
  contributionTypeLabel,
  initials,
  relativeTime,
  tierColorVar,
} from '../../../lib/display';

interface PageProps {
  params: { userId: string };
  searchParams: { server?: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  if (!SNOWFLAKE_RE.test(params.userId)) return { title: 'dcRep' };
  const res = await loadProfile(params.userId);
  if (res.status !== 'ok') return { title: 'dcRep profile' };
  const { profile, primary } = res.view;
  return {
    title: `${profile.username} · ${profile.score}/1000 — dcRep`,
    description: `${profile.username}'s reputation in ${primary.name}.`,
  };
}

export default async function ProfilePage({ params, searchParams }: PageProps) {
  if (!SNOWFLAKE_RE.test(params.userId)) notFound();

  const res = await loadProfile(params.userId, searchParams.server);
  if (res.status === 'not_found') notFound();
  if (res.status === 'opted_out') {
    return (
      <main className="page" style={{ maxWidth: 560 }}>
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
            This profile is private
          </div>
          <p style={{ color: 'var(--text-2)' }}>
            {res.username ? `${res.username} has` : 'This member has'} opted out of public reputation
            display.
          </p>
        </div>
      </main>
    );
  }

  const { profile, primary, servers, rank, best, endorsements } = res.view;
  const latest = profile.history[profile.history.length - 1];
  const scores = {
    Q: Math.round(latest?.q ?? 0),
    V: Math.round(latest?.v ?? 0),
    I: Math.round(latest?.i ?? 0),
    C: Math.round(latest?.c ?? 0),
  };
  const series = profile.history.map((h) => h.total);
  const delta = series.length > 1 ? series[series.length - 1]! - series[0]! : 0;

  const tierDef = tierForScore(profile.score);
  const { next, pointsTo } = nextTier(profile.score);
  const nextPct = next
    ? Math.min(100, Math.round(((profile.score - tierDef.minScore) / (next.minScore - tierDef.minScore)) * 100))
    : 100;

  const secondary = (profile.secondaryArchetypes as Archetype[]) ?? [];
  const primaryArch = profile.primaryArchetype as Archetype | null;

  return (
    <main className="page">
      {/* Header card */}
      <section className="card" style={{ display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flex: 1, minWidth: 280 }}>
          <div
            className="display"
            style={{
              width: 96,
              height: 96,
              borderRadius: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 34,
              flex: 'none',
              ...avatarStyle(profile.discordUserId),
            }}
          >
            {initials(profile.username)}
          </div>
          <div>
            <div className="display" style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.05 }}>
              {profile.username}
            </div>
            <div style={{ color: 'var(--text-3)', fontSize: 14, marginTop: 3 }}>
              in {primary.name}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 13, flexWrap: 'wrap' }}>
              <TierChip tier={profile.tier} />
              {primaryArch && <span className="chip chip-muted">{ARCHETYPE_META[primaryArch].label}</span>}
              {profile.vacationMode && <span className="chip chip-muted">On vacation</span>}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 9, minWidth: 230 }}>
          <div className="mono" style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 60, fontWeight: 600, lineHeight: 0.9 }}>{profile.score}</span>
            <span style={{ fontSize: 18, color: 'var(--text-3)' }}>/1000</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {rank && (
              <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
                Rank <b className="mono" style={{ color: 'var(--text)' }}>#{rank.rank}</b> of {rank.of}
              </span>
            )}
            {delta !== 0 && (
              <span
                className="mono"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 9px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                  background: `color-mix(in oklab, ${delta > 0 ? 'var(--good)' : 'var(--bad)'} 15%, transparent)`,
                  color: delta > 0 ? 'var(--good)' : 'var(--bad)',
                }}
              >
                {delta > 0 ? '▲' : '▼'} {delta > 0 ? '+' : ''}{delta} · 30d
              </span>
            )}
          </div>
          <div style={{ width: 230, marginTop: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-3)', marginBottom: 5 }}>
              <span>{tierDef.label}</span>
              <span>{next ? `${pointsTo} pts to ${next.label}` : 'Top tier'}</span>
            </div>
            <div style={{ height: 7, borderRadius: 999, background: 'var(--surface-3)', overflow: 'hidden' }}>
              <div style={{ height: '100%', borderRadius: 999, background: tierColorVar(profile.tier), width: `${nextPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      <div style={{ height: 20 }} />
      <ScoreBreakdown scores={scores} score={profile.score} />
      <div style={{ height: 20 }} />

      {/* Two-column body */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div className="eyebrow">Score · last 30 days</div>
              {delta !== 0 && (
                <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: delta > 0 ? 'var(--good)' : 'var(--bad)' }}>
                  {delta > 0 ? '+' : ''}{delta}
                </span>
              )}
            </div>
            <div style={{ margin: '6px -4px 0' }}>
              <Sparkline values={series} color={tierColorVar(profile.tier)} />
            </div>
          </div>

          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Best contributions</div>
            {best.length === 0 ? (
              <Empty>No scored contributions yet.</Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                {best.map((c) => (
                  <div
                    key={c.messageDiscordId}
                    style={{ display: 'flex', gap: 14, padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 10.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase',
                            padding: '2px 7px', borderRadius: 5,
                            background: `color-mix(in oklab, ${contributionTypeColor(c.type)} 16%, transparent)`,
                            color: contributionTypeColor(c.type),
                          }}
                        >
                          {contributionTypeLabel(c.type)}
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{relativeTime(c.scoredAt)}</span>
                      </div>
                      <div style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.45, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {c.snippet || '—'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 7, flex: 'none' }}>
                      <span className="mono" style={{ fontSize: 16, fontWeight: 600, color: 'var(--good)' }}>{c.qualityScore}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>♥ {c.reactionCount}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Archetype</div>
            {primaryArch ? (
              <>
                <div className="display" style={{ fontSize: 24, fontWeight: 700, color: tierColorVar(profile.tier) }}>
                  {ARCHETYPE_META[primaryArch].label}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.5, marginTop: 7 }}>
                  {ARCHETYPE_META[primaryArch].desc}
                </div>
                {secondary.length > 0 && (
                  <div style={{ display: 'flex', gap: 7, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 600 }}>Also:</span>
                    {secondary.map((s) => (
                      <span key={s} className="chip chip-muted" style={{ fontSize: 12.5 }}>{ARCHETYPE_META[s]?.label ?? s}</span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <Empty>Not enough activity to assign an archetype.</Empty>
            )}
          </div>

          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Badges · {profile.badges.length} of 8</div>
            {profile.badges.length === 0 ? (
              <Empty>No badges earned yet.</Empty>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                {(profile.badges as Badge[]).map((b) => (
                  <div key={b} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7 }} title={BADGE_META[b]?.label ?? b}>
                    <div
                      className="display"
                      style={{
                        width: 48, height: 48, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: 15, background: 'var(--accent-soft)', color: 'var(--accent-2)',
                      }}
                    >
                      {BADGE_META[b]?.glyph ?? '?'}
                    </div>
                    <span style={{ fontSize: 10.5, color: 'var(--text-3)', textAlign: 'center', lineHeight: 1.2 }}>
                      {BADGE_META[b]?.label ?? b}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Endorsements</div>
            {endorsements.length === 0 ? (
              <Empty>No endorsements yet.</Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {endorsements.map((e, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: 12 }}>
                    <div
                      className="display"
                      style={{ width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flex: 'none', ...avatarStyle(e.fromDiscordUserId) }}
                    >
                      {initials(e.from)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13.5, fontWeight: 600 }}>{e.from}</span>
                        {e.type === 'mod_high_value' && (
                          <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 5, background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
                            HIGH VALUE
                          </span>
                        )}
                      </div>
                      {e.reason && <div style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.4, marginTop: 3 }}>{e.reason}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {servers.length > 1 && (
            <div className="card">
              <div className="eyebrow" style={{ marginBottom: 14 }}>Also active in</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {servers
                  .filter((s) => s.serverId !== primary.serverId)
                  .map((s) => (
                    <a
                      key={s.serverId}
                      href={`/u/${profile.discordUserId}?server=${s.serverId}`}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', fontSize: 13.5 }}
                    >
                      <span style={{ color: 'var(--text-2)' }}>{s.name}</span>
                      <span className="mono" style={{ color: 'var(--text-3)' }}>{s.score}</span>
                    </a>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div style={{ color: 'var(--text-3)', fontSize: 13, padding: '4px 0' }}>{children}</div>;
}
