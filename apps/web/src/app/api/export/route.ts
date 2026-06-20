/**
 * Member data export (§5.7 / §6.8) — CSV of the signed-in user's standing +
 * recent contributions across all their dcRep servers.
 */

import { db, getContributionFeed, getMemberServers, resolveServerMemberForUser } from '@dcrep/db';
import { getSession } from '@/lib/session';

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) return new Response('Unauthorized', { status: 401 });

  const servers = await getMemberServers(db, session.user.id);
  const lines: string[] = ['server,score,tier,opted_out,channel_type,contribution_type,quality,reactions,scored_at,snippet'];

  for (const s of servers) {
    const member = await resolveServerMemberForUser(db, s.serverId, session.user.id);
    if (!member) continue;
    const feed = await getContributionFeed(db, member.id, 365, 1000);
    if (feed.length === 0) {
      lines.push([s.name, s.score, s.tier, s.optedOut, '', '', '', '', '', ''].map(csvCell).join(','));
      continue;
    }
    for (const c of feed) {
      lines.push(
        [s.name, s.score, s.tier, s.optedOut, c.channelType, c.type, c.qualityScore, c.reactionCount, c.scoredAt.toISOString(), c.snippet]
          .map(csvCell)
          .join(','),
      );
    }
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="dcrep-export-${session.user.id}.csv"`,
    },
  });
}
