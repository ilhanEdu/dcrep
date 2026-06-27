/**
 * Public server leaderboard (§5.4) — /s/{serverId}/leaderboard?board=<type>.
 *
 * Seven board types (Top, Helpers, Researchers, Most Endorsed, Rising Stars,
 * Legends, Past Pillars). Opted-out members are excluded at the query layer;
 * admins can make a server's leaderboards private.
 */

import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';
import { db, getLeaderboard, type LeaderboardRow, type LeaderboardType } from '@dcrep/db';
import { TierChip } from '../../../../components/ui/TierChip';
import { Avatar } from '../../../../components/ui/Avatar';
import { cachedGetServer, cachedTrackedCount } from '../../../../lib/cache';

// §4.13/§7.5 — cache the (hot, public) leaderboard query for 60s to cut DB load.
const cachedLeaderboard = unstable_cache(
  (serverId: string, board: LeaderboardType) => getLeaderboard(db, serverId, board, 25),
  ['public-leaderboard'],
  { revalidate: 60, tags: ['leaderboard'] },
);

const BOARDS: { key: LeaderboardType; label: string; blurb: string }[] = [
  { key: 'top', label: 'Top Reputation', blurb: 'Highest overall reputation.' },
  { key: 'helpers', label: 'Helpers', blurb: 'Members who unblock others in help channels.' },
  { key: 'researchers', label: 'Researchers', blurb: 'Deep, well-sourced contributors.' },
  { key: 'most_endorsed', label: 'Most Endorsed', blurb: 'Most peer + mod endorsements received.' },
  { key: 'rising', label: 'Rising Stars', blurb: 'Biggest 30-day reputation gains.' },
  { key: 'legends', label: 'All-Time Legends', blurb: 'Members who reached the top tiers.' },
  { key: 'past_pillars', label: 'Past Pillars', blurb: 'Former pillars who have gone quiet.' },
];

interface PageProps {
  params: { serverId: string };
  searchParams: { board?: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const server = await cachedGetServer(params.serverId);
  return { title: server ? `${server.name} leaderboard` : 'Leaderboard' };
}

function resolveBoard(value?: string): LeaderboardType {
  return BOARDS.find((b) => b.key === value)?.key ?? 'top';
}

export default async function LeaderboardPage({ params, searchParams }: PageProps) {
  const server = await cachedGetServer(params.serverId);
  if (!server) notFound();

  if (!server.leaderboardPublic) {
    return (
      <main className="page" style={{ maxWidth: 560 }}>
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
            Leaderboard is private
          </div>
          <p style={{ color: 'var(--text-2)' }}>
            The admins of <b>{server.name}</b> have set this server&apos;s leaderboards to private.
          </p>
        </div>
      </main>
    );
  }

  // §16 #25 — small servers show a placeholder until 10+ tracked members.
  const tracked = await cachedTrackedCount(server.id);
  if (tracked < 10) {
    return (
      <main className="page" style={{ maxWidth: 560 }}>
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Not enough data yet</div>
          <p style={{ color: 'var(--text-2)' }}>
            <b>{server.name}</b> needs at least 10 tracked members before leaderboards appear. Keep contributing —
            it&apos;ll fill in soon.
          </p>
        </div>
      </main>
    );
  }

  const board = resolveBoard(searchParams.board);
  const active = BOARDS.find((b) => b.key === board)!;
  const rows = await cachedLeaderboard(server.id, board);

  return (
    <main className="page">
      <header style={{ marginBottom: 24 }}>
        <div className="eyebrow">Leaderboard</div>
        <h1 className="display" style={{ fontSize: 30, fontWeight: 700, margin: '6px 0 0' }}>{server.name}</h1>
      </header>

      {/* Board tabs */}
      <nav style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {BOARDS.map((b) => (
          <a
            key={b.key}
            href={`/s/${params.serverId}/leaderboard?board=${b.key}`}
            className="chip"
            style={
              b.key === board
                ? { background: 'var(--accent-soft)', color: 'var(--accent-2)' }
                : { background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border)', fontWeight: 600 }
            }
          >
            {b.label}
          </a>
        ))}
      </nav>
      <p style={{ color: 'var(--text-3)', fontSize: 13, margin: '0 0 18px' }}>{active.blurb}</p>

      <div className="card" style={{ padding: 8 }}>
        {rows.length === 0 ? (
          <div style={{ color: 'var(--text-3)', fontSize: 14, padding: 32, textAlign: 'center' }}>
            No members on this board yet.
          </div>
        ) : (
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map((r) => (
              <LeaderboardItem key={r.serverMemberId} row={r} />
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}

/** Days since a member was last active, or null if unknown / recently active. */
function inactiveDays(lastActive: Date | null): number | null {
  if (!lastActive) return null;
  const days = Math.floor((Date.now() - new Date(lastActive).getTime()) / 86_400_000);
  return days >= 14 ? days : null;
}

function LeaderboardItem({ row }: { row: LeaderboardRow }) {
  const medal = row.rank <= 3;
  const stale = inactiveDays(row.lastActive);
  return (
    <li>
      <a
        href={`/u/${row.discordUserId}`}
        style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 'var(--radius-md)' }}
      >
        <span
          className="mono"
          style={{
            width: 30, textAlign: 'right', fontSize: 15, fontWeight: 700,
            color: medal ? 'var(--warn)' : 'var(--text-3)',
          }}
        >
          {row.rank}
        </span>
        <Avatar id={row.discordUserId} username={row.username} avatar={row.avatar} size={38} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
          <span style={{ fontWeight: 600, fontSize: 14.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {row.username}
          </span>
          {stale !== null && (
            <span
              className="chip"
              title={`No activity in ${stale} days — standing is held by tier-floor protection`}
              style={{ flex: 'none', background: 'var(--surface-2)', color: 'var(--text-3)', border: '1px solid var(--border)', fontSize: 11, fontWeight: 600 }}
            >
              inactive {stale}d
            </span>
          )}
        </span>
        <TierChip tier={row.tier} />
        <span className="mono" style={{ fontSize: 16, fontWeight: 600, width: 56, textAlign: 'right' }}>{row.score}</span>
      </a>
    </li>
  );
}
