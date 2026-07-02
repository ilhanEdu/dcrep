/**
 * /crypto — landing page for crypto & web3 communities. A NEW route that
 * reuses the site's existing design vocabulary (cards, chips, eyebrows,
 * buttons); the homepage is untouched.
 */

import type { Metadata } from 'next';
import { inviteUrl } from '@/lib/discord';
import { inviteHref } from '@/lib/waitlist';

export const metadata: Metadata = {
  title: 'dcRep for crypto communities — sybil-resistant reputation',
  description:
    'Know who actually carries your crypto community. Sybil-resistant contributor ranking, anti-farming detection, airdrop/whitelist-ready exports, and non-custodial USDC/USDT billing.',
};

const PAINS = [
  {
    emoji: '🤖',
    title: 'Airdrop farmers look like members',
    body: 'Fresh wallets, fresh Discord accounts, "gm" spam and copy-pasted alpha — volume-based XP bots rank them at the top.',
  },
  {
    emoji: '🗳️',
    title: 'Whitelists reward grinders, not contributors',
    body: 'Grind-to-level systems select for people who script activity — exactly who you don\'t want minting first.',
  },
  {
    emoji: '🌊',
    title: 'Real contributors drown',
    body: 'The member who warns people off a scam contract at 3am earns less XP than someone spamming stickers.',
  },
];

const FEATURES = [
  {
    emoji: '🛡️',
    title: '8-module anti-gaming engine',
    body: 'Sybil clusters, endorsement rings, reaction trading, spam bursts, duplicated content, flooding, mod abuse, and fake-helpful replies — detected automatically, penalized transparently.',
  },
  {
    emoji: '🧠',
    title: 'AI that reads substance, not length',
    body: 'The AI judge scores what a message actually contributes — chart analysis with reasoning beats "wen moon". Teach it your community\'s culture in plain English; "gm" being culture is your call.',
  },
  {
    emoji: '📤',
    title: 'Airdrop & whitelist-ready exports',
    body: 'Export your contributor ranking as data. Reward the top of a reputation curve that was expensive to fake, instead of a level curve that was free to grind.',
  },
  {
    emoji: '🪙',
    title: 'Crypto-native billing',
    body: 'Pay in USDC or USDT, verified on-chain, settled directly to a wallet — non-custodial, no card, no processor. Built the way your community already pays for things.',
  },
  {
    emoji: '📈',
    title: 'Reputation that decays',
    body: 'Scores reflect current standing. A farmer who grinds for two weeks and leaves slides back down; your long-term regulars stay on top.',
  },
  {
    emoji: '🔍',
    title: 'AI insights on any member',
    body: 'One click gives mods a briefing on any member: strengths, patterns, concerns, and a promote/watch/review recommendation grounded in their actual activity.',
  },
];

export default function CryptoLanding() {
  const addHref = inviteHref(inviteUrl());

  return (
    <main>
      {/* Hero */}
      <section className="section" style={{ textAlign: 'center', paddingTop: 72, paddingBottom: 48 }}>
        <span className="chip" style={{ background: 'color-mix(in oklab, var(--accent-2) 16%, transparent)', color: 'var(--accent-2)', marginBottom: 18, display: 'inline-flex' }}>
          For crypto &amp; web3 communities
        </span>
        <h1 className="display" style={{ fontSize: 'clamp(30px, 5vw, 46px)', fontWeight: 800, lineHeight: 1.12, margin: '0 auto', maxWidth: 760 }}>
          Your next airdrop deserves better than a level-grind list.
        </h1>
        <p style={{ color: 'var(--text-2)', fontSize: 16.5, lineHeight: 1.6, maxWidth: 620, margin: '18px auto 0' }}>
          dcRep ranks your members by the <b>quality</b> of what they contribute — with sybil
          resistance and anti-farming built in — so whitelists, airdrops, and mod picks go to the
          people who actually carry your community.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 28, flexWrap: 'wrap' }}>
          <a className="btn btn-primary" href={addHref} style={{ padding: '12px 26px', fontSize: 15 }}>
            Add dcRep to your server
          </a>
          <a className="btn" href="/docs/scoring" style={{ padding: '12px 26px', fontSize: 15, border: '1px solid var(--border)' }}>
            How scoring works
          </a>
        </div>
      </section>

      {/* Pain */}
      <section className="section-tight" style={{ paddingBottom: 8 }}>
        <div className="eyebrow" style={{ textAlign: 'center', marginBottom: 18 }}>The problem with XP bots</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          {PAINS.map((p) => (
            <div key={p.title} className="card" style={{ padding: 20 }}>
              <div style={{ fontSize: 24 }}>{p.emoji}</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 10 }}>{p.title}</div>
              <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.6, margin: '8px 0 0' }}>{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="section-tight">
        <div className="eyebrow" style={{ textAlign: 'center', marginBottom: 18 }}>Built for how crypto communities actually work</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {FEATURES.map((f) => (
            <div key={f.title} className="card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 20 }}>{f.emoji}</span>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{f.title}</span>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.6, margin: '10px 0 0' }}>{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="section-tight">
        <div className="eyebrow" style={{ textAlign: 'center', marginBottom: 18 }}>Live in minutes</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, maxWidth: 900, margin: '0 auto' }}>
          {[
            ['1', 'Invite the bot', 'A 2-minute setup wizard assigns channel types and tier roles.'],
            ['2', 'It reads your history', 'dcRep replays the last 90 days — your real top contributors appear immediately.'],
            ['3', 'Reward with confidence', 'Leaderboards, tier roles, mod shortlists, and exportable rankings — farm-resistant by default.'],
          ].map(([n, title, body]) => (
            <div key={n} className="card" style={{ padding: 20, textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent-2)' }}>{n}</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 8 }}>{title}</div>
              <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.55, margin: '8px 0 0' }}>{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="section-tight" style={{ paddingBottom: 64 }}>
        <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <h2 className="display" style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>
            Sort the diamond hands from the farm bots.
          </h2>
          <p style={{ color: 'var(--text-2)', fontSize: 14.5, margin: '12px auto 0', maxWidth: 520, lineHeight: 1.6 }}>
            Free for servers up to 500 members. Paid plans from $19/mo, payable in USDC/USDT —
            straight from your community wallet.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 22, flexWrap: 'wrap' }}>
            <a className="btn btn-primary" href={addHref} style={{ padding: '12px 26px', fontSize: 15 }}>Add to Discord</a>
            <a className="btn" href="/pricing" style={{ padding: '12px 26px', fontSize: 15, border: '1px solid var(--border)' }}>See pricing</a>
          </div>
        </div>
      </section>
    </main>
  );
}
