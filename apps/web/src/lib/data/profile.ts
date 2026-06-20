/**
 * Server-side profile loader: composes the db queries into the view model the
 * public profile page renders. Picks the member's highest-scoring (or
 * requested) server as the primary context, and respects opt-out.
 */

import {
  db,
  getBestContributions,
  getMemberServers,
  getProfile,
  getRank,
  getReceivedEndorsements,
  type BestContribution,
  type MemberProfile,
  type MemberServerStanding,
  type ReceivedEndorsement,
} from '@dcrep/db';

export interface ProfileView {
  profile: MemberProfile;
  primary: MemberServerStanding;
  servers: MemberServerStanding[];
  rank: { rank: number; of: number } | null;
  best: BestContribution[];
  endorsements: ReceivedEndorsement[];
}

export type ProfileResult =
  | { status: 'ok'; view: ProfileView }
  | { status: 'not_found' }
  | { status: 'opted_out'; username?: string };

export async function loadProfile(discordUserId: string, serverId?: string): Promise<ProfileResult> {
  const allServers = await getMemberServers(db, discordUserId);
  if (allServers.length === 0) return { status: 'not_found' };

  const visible = allServers.filter((s) => !s.optedOut);
  if (visible.length === 0) return { status: 'opted_out' };

  const primary = (serverId && visible.find((s) => s.serverId === serverId)) || visible[0]!;

  const profile = await getProfile(db, primary.serverId, discordUserId);
  if (!profile) return { status: 'not_found' };
  if (profile.optedOut) return { status: 'opted_out', username: profile.username };

  const [rank, best, endorsements] = await Promise.all([
    getRank(db, profile.serverMemberId),
    getBestContributions(db, profile.serverMemberId, 5),
    getReceivedEndorsements(db, profile.serverMemberId, 5),
  ]);

  return { status: 'ok', view: { profile, primary, servers: visible, rank, best, endorsements } };
}
