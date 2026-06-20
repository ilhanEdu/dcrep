/**
 * Landing page (§5.1) — what dcRep is, how it works, and the "Add to server"
 * CTA (Discord bot invite). Consistent with the app's design system.
 */

import { DEFAULT_TIERS } from '@dcrep/shared';
import { COMPONENTS } from '@/lib/display';

// Bot invite: View Channels, Send Messages, Read History, Add Reactions, Manage Roles.
const BOT_PERMISSIONS = 268504128;

function inviteUrl(): string {
  const clientId = process.env.DISCORD_CLIENT_ID ?? '';
  return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=${BOT_PERMISSIONS}&scope=bot+applications.commands`;
}

const STEPS = [
  { n: '01', title: 'Add the bot', body: 'Invite dcRep and run the 5-minute setup wizard to map your channels and roles.' },
  { n: '02', title: 'It watches quietly', body: 'Every message, reaction, and endorsement is scored for substance — not volume — with anti-gaming built in.' },
  { n: '03', title: 'Reputation emerges', body: 'Members earn tiers, archetypes, and roles automatically. Your best people finally get noticed.' },
];

export default function Home() {
  return (
    <main>
      <section style={{ maxWidth: 880, margin: '0 auto', padding: '72px 24px 40px', textAlign: 'center' }}>
        <div className="chip" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)', margin: '0 auto 20px' }}>
          A reputation layer for Discord
        </div>
        <h1 className="display" style={{ fontSize: 'clamp(34px, 6vw, 60px)', fontWeight: 700, lineHeight: 1.04, margin: 0 }}>
          Your best members
          <br />
          deserve <span style={{ color: 'var(--accent-2)' }}>better</span>.
        </h1>
        <p style={{ fontSize: 18, color: 'var(--text-2)', maxWidth: 560, margin: '20px auto 0', lineHeight: 1.5 }}>
          dcRep scores contribution quality — not message count — so the people who actually carry your community rise
          to the top. Tiers, archetypes, and roles, fully automated.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 30, flexWrap: 'wrap' }}>
          <a className="btn btn-primary" href={inviteUrl()} style={{ padding: '12px 22px', fontSize: 15 }}>Add dcRep to your server</a>
          <a className="btn btn-ghost" href="/pricing" style={{ padding: '12px 22px', fontSize: 15 }}>See pricing</a>
        </div>
      </section>

      <section style={{ maxWidth: 1000, margin: '0 auto', padding: '40px 24px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          {STEPS.map((s) => (
            <div key={s.n} className="card">
              <div className="mono" style={{ fontSize: 13, color: 'var(--accent-2)', fontWeight: 600 }}>{s.n}</div>
              <div className="display" style={{ fontSize: 19, fontWeight: 700, marginTop: 10 }}>{s.title}</div>
              <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.5, marginBottom: 0 }}>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section style={{ maxWidth: 1000, margin: '0 auto', padding: '40px 24px' }}>
        <div className="eyebrow" style={{ textAlign: 'center', marginBottom: 18 }}>How the score works</div>
        <div className="card">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            {COMPONENTS.map((c) => (
              <div key={c.key}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span className="mono" style={{ width: 28, height: 28, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, background: `color-mix(in oklab, ${c.colorVar} 18%, transparent)`, color: c.colorVar }}>{c.key}</span>
                  <span style={{ fontWeight: 700 }}>{c.name}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-3)' }}>×{c.weight}%</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.45 }}>{c.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ maxWidth: 1000, margin: '0 auto', padding: '40px 24px 80px' }}>
        <div className="eyebrow" style={{ textAlign: 'center', marginBottom: 18 }}>Seven tiers to climb</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {DEFAULT_TIERS.map((t) => (
            <span key={t.tier} className="chip" style={{ background: `color-mix(in oklab, ${t.color} 16%, transparent)`, color: t.color }}>
              <span className="dot" /> {t.label} <span style={{ opacity: 0.7 }}>{t.minScore}+</span>
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
