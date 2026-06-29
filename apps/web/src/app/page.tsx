/**
 * Landing page (§5.1) — premium build: animated hero, interactive score demo,
 * narrative sections, tier ladder, anti-gaming trust, and footer.
 */

import { DEFAULT_TIERS } from '@dcrep/shared';
import { COMPONENTS } from '@/lib/display';
import { inviteUrl } from '@/lib/discord';
import { inviteHref } from '@/lib/waitlist';
import { LeaderboardHero } from '@/components/landing/LeaderboardHero';
import { ScoreDemo } from '@/components/landing/ScoreDemo';
import { Reveal } from '@/components/landing/Reveal';
import { CountUp } from '@/components/landing/CountUp';
import { Footer } from '@/components/Footer';

const STEPS = [
  { n: '01', title: 'Add the bot', body: 'Invite dcRep and run the 5-minute setup wizard to map your channels and roles.' },
  { n: '02', title: 'It watches quietly', body: 'Every message, reaction, and endorsement is scored for substance — with anti-gaming built in.' },
  { n: '03', title: 'Reputation emerges', body: 'Members earn tiers, archetypes, and roles automatically. Your best people finally get noticed.' },
];

export default function Home() {
  const addHref = inviteHref(inviteUrl());
  return (
    <main style={{ overflowX: 'hidden' }}>
      {/* ── Hero ───────────────────────────────────────────────── */}
      <section style={{ position: 'relative', padding: '72px 24px 80px', overflow: 'hidden' }}>
        <div className="aurora" />
        <div className="bg-grid" style={{ position: 'absolute', inset: 0, zIndex: 0, opacity: 0.6 }} />

        <div className="hero-grid" style={{ maxWidth: 1140, margin: '0 auto' }}>
          <div>
            <span className="chip" style={{ background: 'color-mix(in oklab, var(--accent) 16%, transparent)', color: 'var(--accent-2)', border: '1px solid color-mix(in oklab, var(--accent) 30%, transparent)', marginBottom: 22 }}>
              <span className="dot" /> A reputation layer for Discord
            </span>
            <h1 className="display" style={{ fontSize: 'clamp(36px, 5.4vw, 60px)', fontWeight: 700, lineHeight: 1.03, margin: 0, letterSpacing: '-0.035em' }}>
              Your best members
              <br />
              deserve <span className="gradient-text">better</span>.
            </h1>
            <p style={{ fontSize: 18, color: 'var(--text-2)', maxWidth: 480, margin: '22px 0 0', lineHeight: 1.55 }}>
              dcRep scores contribution quality — not message count — so the people who actually carry your community
              rise to the top.
            </p>
            <div className="hero-cta" style={{ display: 'flex', gap: 12, marginTop: 30, flexWrap: 'wrap' }}>
              <a className="btn btn-primary" href={addHref} style={{ padding: '13px 26px', fontSize: 15 }}>Add dcRep to your server</a>
              <a className="btn btn-ghost" href="#try" style={{ padding: '13px 26px', fontSize: 15 }}>Score a message ↓</a>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 26, color: 'var(--text-3)', fontSize: 13 }}>
              <span className="spectrum-line" style={{ width: 64 }} />
              Seven tiers, from Observer to Legend
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <LeaderboardHero />
          </div>
        </div>
      </section>

      {/* ── Problem ────────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 40 }}>
        <Reveal>
          <div className="glass-card" style={{ padding: 'clamp(28px, 5vw, 48px)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 28, alignItems: 'center' }}>
            <div>
              <div className="eyebrow">The problem</div>
              <h2 className="section-title" style={{ fontSize: 'clamp(24px, 3.4vw, 34px)' }}>Volume isn&apos;t value.</h2>
            </div>
            <p style={{ color: 'var(--text-2)', fontSize: 16.5, lineHeight: 1.6, margin: 0 }}>
              Most activity metrics reward whoever talks the most — advantaging spam and chit-chat over the person who
              quietly writes the one answer everyone needed. dcRep inverts that. A single high-signal post can outweigh
              a hundred one-word replies.
            </p>
          </div>
        </Reveal>
      </section>

      {/* ── How it works ───────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 24 }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: 36 }}>
            <div className="eyebrow">How it works</div>
            <h2 className="section-title">Live in five minutes.</h2>
          </div>
        </Reveal>
        <div className="feature-grid">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 90}>
              <div className="glass-card" style={{ padding: 26, height: '100%' }}>
                <div className="mono" style={{ fontSize: 13, color: 'var(--accent-2)', fontWeight: 600 }}>{s.n}</div>
                <div className="display" style={{ fontSize: 19, fontWeight: 700, marginTop: 12 }}>{s.title}</div>
                <p style={{ fontSize: 14.5, color: 'var(--text-2)', lineHeight: 1.55, marginBottom: 0, marginTop: 8 }}>{s.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Interactive demo ───────────────────────────────────── */}
      <section id="try" className="section" style={{ paddingTop: 24, scrollMarginTop: 70 }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div className="eyebrow">See it think</div>
            <h2 className="section-title">Watch dcRep score a message.</h2>
            <p className="section-sub" style={{ margin: '14px auto 0' }}>
              Quality comes from the message itself — depth, code, links, structure. Pick a sample, or type your own, and watch it read.
            </p>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <ScoreDemo />
        </Reveal>
      </section>

      {/* ── Scoring model ──────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 24 }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div className="eyebrow">The model</div>
            <h2 className="section-title">Four signals, one score.</h2>
            <p className="section-sub" style={{ margin: '14px auto 0' }}>
              Every contribution is weighed across four dimensions — then combined into one number from 0 to 1000.
            </p>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <div className="glass-card" style={{ padding: 'clamp(22px, 4vw, 36px)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 24 }}>
              {COMPONENTS.map((c) => (
                <div key={c.key}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <span className="mono" style={{ width: 30, height: 30, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, background: `color-mix(in oklab, ${c.colorVar} 18%, transparent)`, color: c.colorVar }}>{c.key}</span>
                    <span style={{ fontWeight: 700 }}>{c.name}</span>
                    <span className="mono" style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-3)' }}>×{c.weight}%</span>
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.5 }}>{c.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Tier ladder ────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 24 }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div className="eyebrow">The climb</div>
            <h2 className="section-title">Seven tiers to earn.</h2>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <div className="tier-climb">
            {DEFAULT_TIERS.map((t, i) => (
              <div
                key={t.tier}
                className="tier-step"
                style={{
                  height: `${90 + i * 26}px`,
                  borderTop: `2px solid ${t.color}`,
                  background: `linear-gradient(180deg, color-mix(in oklab, ${t.color} 14%, transparent), transparent 80%)`,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, color: t.color }}>{t.label}</div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>{t.minScore}+</div>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ── Anti-gaming ────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 24 }}>
        <Reveal>
          <div className="glass-card" style={{ padding: 'clamp(28px, 5vw, 48px)', position: 'relative', overflow: 'hidden' }}>
            <div className="glow glow-accent" style={{ width: 320, height: 320, bottom: -160, right: -120, opacity: 0.35 }} />
            <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 28, alignItems: 'center' }}>
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/shield-3d.png"
                  alt=""
                  width={44}
                  height={44}
                  style={{ width: 44, height: 44, marginBottom: 10, display: 'block' }}
                />
                <div className="eyebrow">Fairness</div>
                <h2 className="section-title" style={{ fontSize: 'clamp(24px, 3.4vw, 34px)' }}>Built to resist gaming.</h2>
                <p style={{ color: 'var(--text-2)', fontSize: 16, lineHeight: 1.6, marginTop: 12 }}>
                  A dedicated engine watches for the usual tricks and quietly neutralizes them — so the leaderboard
                  reflects real contribution, not coordination.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {['Reaction trading', 'Endorsement rings', 'Sybil accounts', 'Spam bursts', 'Content duplication', 'Channel flooding', 'Mod abuse', 'Fake-helpful replies'].map((x) => (
                  <span key={x} className="chip" style={{ background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border)', fontWeight: 600 }}>{x}</span>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Final CTA ──────────────────────────────────────────── */}
      <section className="section" style={{ textAlign: 'center', position: 'relative' }}>
        <div className="glow glow-violet" style={{ width: 460, height: 300, bottom: -60, left: '50%', transform: 'translateX(-50%)', opacity: 0.4 }} />
        <Reveal>
          <div style={{ position: 'relative' }}>
            <h2 className="display" style={{ fontSize: 'clamp(28px, 5vw, 46px)', fontWeight: 700, letterSpacing: '-0.03em', margin: 0 }}>
              Give your community<br />a reason to <span className="gradient-text">contribute</span>.
            </h2>
            <div style={{ marginTop: 14, color: 'var(--text-3)', fontSize: 14 }}>
              Free to start · <CountUp value={500} /> members included
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 28, flexWrap: 'wrap' }}>
              <a className="btn btn-primary" href={addHref} style={{ padding: '14px 26px', fontSize: 15 }}>Add dcRep to your server</a>
              <a className="btn btn-ghost" href="/docs" style={{ padding: '14px 26px', fontSize: 15 }}>Read the docs</a>
            </div>
          </div>
        </Reveal>
      </section>

      <Footer />
    </main>
  );
}
