/**
 * Site-wide Open Graph image (§7.7) — branded card shown when the landing page
 * is shared. Profiles have their own dynamic OG image.
 */

import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'dcRep — a reputation layer for Discord';

const TIERS = ['#8a93a8', '#6f8fd8', '#3fb4a3', '#57b06f', '#d8a44e', '#9b7fe0', '#e088a0'];

export default function Image() {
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
          backgroundImage: 'radial-gradient(900px circle at 15% -10%, rgba(88,101,242,0.35), transparent 55%), radial-gradient(700px circle at 100% 0%, rgba(130,139,255,0.22), transparent 55%)',
          color: '#e8eaf0',
          padding: 72,
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 32, fontWeight: 700 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#5865F2,#828bff)' }} />
          dcRep
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 82, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05, display: 'flex' }}>
            Your best members deserve better.
          </div>
          <div style={{ fontSize: 34, color: '#a6abbd', marginTop: 22, maxWidth: 900, display: 'flex' }}>
            Reputation that rewards contribution quality — not message volume.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', height: 8, width: 280, borderRadius: 8, overflow: 'hidden' }}>
            {TIERS.map((c) => (
              <div key={c} style={{ flex: 1, background: c }} />
            ))}
          </div>
          <div style={{ fontSize: 24, color: '#6e7588' }}>Observer → Legend</div>
        </div>
      </div>
    ),
    size,
  );
}
