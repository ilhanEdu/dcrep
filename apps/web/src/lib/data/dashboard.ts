/**
 * Server-side loaders for the logged-in member dashboard (§5.6).
 */

import {
  db,
  getContributionFeed,
  getGivenEndorsements,
  getProfile,
  getRank,
  getReceivedEndorsements,
  resolveServerMemberForUser,
  type FeedItem,
  type GivenEndorsement,
  type MemberProfile,
  type ReceivedEndorsement,
} from '@dcrep/db';

export interface ServerDashboard {
  profile: MemberProfile;
  serverMemberId: string;
  rank: { rank: number; of: number } | null;
  feed: FeedItem[];
  received: ReceivedEndorsement[];
  given: GivenEndorsement[];
}

export async function loadServerDashboard(
  serverId: string,
  discordUserId: string,
): Promise<ServerDashboard | null> {
  const member = await resolveServerMemberForUser(db, serverId, discordUserId);
  if (!member) return null;
  const profile = await getProfile(db, serverId, discordUserId);
  if (!profile) return null;

  const [rank, feed, received, given] = await Promise.all([
    getRank(db, member.id),
    getContributionFeed(db, member.id, 30, 50),
    getReceivedEndorsements(db, member.id, 8),
    getGivenEndorsements(db, member.id, 8),
  ]);

  return { profile, serverMemberId: member.id, rank, feed, received, given };
}
