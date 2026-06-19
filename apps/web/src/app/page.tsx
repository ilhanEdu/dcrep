import { DEFAULT_TIERS } from '@dcrep/shared';
import { tierForScore } from '@dcrep/scoring';

/**
 * Placeholder landing page. This Next.js app is the rebuild target for the
 * standalone web prototype (`dcRep (standalone).html`). Phase 5 ports the
 * prototype's Profile / Leaderboard / Dashboard / Mod / Admin views here,
 * wired to the live database via API routes.
 *
 * Rendering the tier ladder below confirms the shared + scoring packages are
 * correctly wired into the web app.
 */
export default function Home() {
  const sampleScore = 612;
  const tier = tierForScore(sampleScore);

  return (
    <main style={{ maxWidth: 720, margin: '4rem auto', padding: '0 1.5rem', fontFamily: 'system-ui' }}>
      <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>dcRep</h1>
      <p style={{ color: '#666' }}>A reputation layer for Discord — web app (scaffold).</p>

      <section style={{ marginTop: '2rem' }}>
        <h2 style={{ fontSize: '1.1rem' }}>Tier ladder</h2>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {DEFAULT_TIERS.map((t) => (
            <li
              key={t.tier}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.5rem 0.75rem',
                borderLeft: `4px solid ${t.color}`,
                background: t.tier === tier.tier ? '#f4f4f5' : 'transparent',
                marginBottom: 4,
              }}
            >
              <span>{t.label}</span>
              <span style={{ color: '#888' }}>{t.minScore}+</span>
            </li>
          ))}
        </ul>
        <p style={{ color: '#888', fontSize: '0.9rem' }}>
          Example: a score of {sampleScore} → <strong>{tier.label}</strong>.
        </p>
      </section>
    </main>
  );
}
