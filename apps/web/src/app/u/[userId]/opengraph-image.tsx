/**
 * Dynamic Open Graph image for shared profiles (§7.7). Renders the member's
 * tier, score, and name onto a branded card.
 */

import { ImageResponse } from 'next/og';
import { SNOWFLAKE_RE, TIER_BY_NAME } from '@dcrep/shared';
import { loadProfile } from '../../../lib/data/profile';

export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'dcRep reputation profile';

export default async function Image({ params }: { params: { userId: string } }) {
  let name = 'dcRep';
  let score: number | null = null;
  let tierLabel = '';
  let color = '#5865F2';

  if (SNOWFLAKE_RE.test(params.userId)) {
    const res = await loadProfile(params.userId);
    if (res.status === 'ok') {
      name = res.view.profile.username;
      score = res.view.profile.score;
      const def = TIER_BY_NAME[res.view.profile.tier];
      tierLabel = def.label;
      color = def.color;
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#0c0d11',
          color: '#e8eaf0',
          padding: 72,
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 30, fontWeight: 700 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg,#5865F2,#828bff)' }} />
          dcRep
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -1 }}>{name}</div>
          {score !== null ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginTop: 12 }}>
              <span style={{ fontSize: 96, fontWeight: 800, color }}>{score}</span>
              <span style={{ fontSize: 36, color: '#888fa1' }}>/ 1000</span>
              <span
                style={{
                  marginLeft: 16,
                  fontSize: 30,
                  fontWeight: 700,
                  color,
                  padding: '8px 22px',
                  borderRadius: 999,
                  background: `${color}22`,
                }}
              >
                {tierLabel}
              </span>
            </div>
          ) : (
            <div style={{ fontSize: 34, color: '#a6abbd', marginTop: 16 }}>
              Reputation that rewards contribution quality.
            </div>
          )}
        </div>

        <div style={{ fontSize: 26, color: '#6e7588' }}>A reputation layer for Discord</div>
      </div>
    ),
    size,
  );
}
