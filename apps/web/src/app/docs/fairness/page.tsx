import { Pager } from '../Pager';

export const metadata = { title: 'Fairness & anti-gaming' };

export default function Fairness() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">How it works</span>
      <h1>Fairness &amp; anti-gaming</h1>
      <p className="lead">
        A reputation system is only worth anything if it can&rsquo;t be cheated. dcRep runs a
        dedicated anti-gaming engine that watches for the common ways people try to inflate scores
        and quietly neutralizes them.
      </p>

      <div className="docs-callout">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/shield-3d.png" alt="" width={20} height={20} style={{ width: 20, height: 20, display: 'block' }} />
        <span>
          We describe <strong>what</strong> dcRep detects, but not the exact thresholds and timing
          windows — publishing those would just be a cheat sheet. The detectors are tuned to catch
          manipulation while leaving normal, enthusiastic participation untouched.
        </span>
      </div>

      <h2>What dcRep watches for</h2>
      <table className="docs-table">
        <thead><tr><th>Pattern</th><th>What it is</th><th>What happens</th></tr></thead>
        <tbody>
          <tr><td><strong>Reaction trading</strong></td><td>Two people — or a rotating group of three or more — repeatedly reacting to each other to farm validation</td><td>The exchanged reactions lose most of their weight</td></tr>
          <tr><td><strong>Endorsement rings</strong></td><td>Groups endorsing each other in a closed loop</td><td>Reciprocal endorsements are zeroed; the ring goes on cooldown</td></tr>
          <tr><td><strong>Sybil accounts</strong></td><td>Fresh or empty accounts created to boost a target</td><td>Their endorsements carry little to no weight</td></tr>
          <tr><td><strong>Spam bursts</strong></td><td>Rapid-fire short messages to fake activity</td><td>Penalty plus a short cooldown (off-topic channels are exempt)</td></tr>
          <tr><td><strong>Content duplication</strong></td><td>Re-posting the same or near-identical text</td><td>Duplicates are damped or penalized</td></tr>
          <tr><td><strong>Channel flooding</strong></td><td>Dumping many messages in one channel for credit</td><td>Diminishing returns on each additional message</td></tr>
          <tr><td><strong>Moderator abuse</strong></td><td>Self-endorsement or repeatedly boosting the same person</td><td>Blocked or flagged for review, always logged</td></tr>
          <tr><td><strong>Fake-helpful replies</strong></td><td>Empty &ldquo;answers&rdquo; in help channels to farm impact</td><td>Must clear a substance bar to earn help credit</td></tr>
        </tbody>
      </table>

      <h2>Flags, not silent verdicts</h2>
      <p>
        Many detections create a <strong>flag</strong> rather than an instant punishment.
        Moderators see flags in a review queue on the dashboard, with the supporting evidence, and
        confirm or dismiss them. Automatic penalties that <em>are</em> applied immediately (like a
        spam burst) can still be appealed.
      </p>

      <h2>An immutable trail</h2>
      <p>
        Every moderator and admin action — endorsements, penalties, config changes, resets — is
        written to an append-only audit log whose entries can&rsquo;t be altered after the fact. That keeps the
        people with power over scores accountable too, and self-dealing (an admin inflating their
        own score) is structurally blocked.
      </p>

      <h2>Appeals</h2>
      <p>
        If a member believes a penalty was wrong, <code>/appeal</code> opens a case a moderator
        reviews. Reversible penalties are undone when an appeal succeeds. The goal is a system
        that&rsquo;s strict on manipulation but fair to honest mistakes.
      </p>

      <Pager slug="fairness" />
    </article>
  );
}
