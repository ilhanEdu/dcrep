import { Pager } from '../Pager';

export const metadata = { title: 'How scoring works' };

export default function Scoring() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">How it works</span>
      <h1>How scoring works</h1>
      <p className="lead">
        A member&rsquo;s reputation is a single number from <strong>0 to 1000</strong>, built
        from four weighted components and reduced by any penalties. The model is transparent and
        identical everywhere — the bot and the website compute it from the same code.
      </p>

      <h2>The formula</h2>
      <pre><code>{`Base  (0–100)  = Quality·0.35 + Validation·0.30 + Impact·0.20 + Consistency·0.15
Score (0–1000) = clamp( Base × 10 − penalties , 0 , 1000 )`}</code></pre>
      <p>
        Each of the four components is itself a 0&ndash;100 value. They&rsquo;re combined by the
        weights above into a base score, scaled to the 0&ndash;1000 range, then any penalties are
        subtracted. The result is clamped so it never goes below 0 or above 1000.
      </p>

      <h2>1. Quality — 35%</h2>
      <p>
        Scored from the message itself, with <em>no</em> input from anyone else. dcRep looks at
        signals of substance: length past a sensible threshold, code blocks, links, lists and
        step-by-step structure, and whether the post fits the channel it&rsquo;s in (a detailed
        answer in a help channel counts for more than the same text in off-topic). Low-effort and
        near-duplicate posts are damped.
      </p>
      <div className="docs-callout">
        <span>💡</span>
        <span>Because Quality needs no reactions or endorsements, a member earns real score just by writing genuinely useful messages — even if nobody reacts.</span>
      </div>

      <h3>The AI judge (optional)</h3>
      <p>
        Servers can upgrade Quality from rules to an <strong>AI judge</strong> that actually reads
        substantial messages and scores how much value they add to <em>that</em> community. Admins
        teach it in plain English (what the server is about, what it values, what never earns
        points) and coach it by reacting 👍/👎 to its judgments. It only starts affecting scores
        after it demonstrably agrees with the admin&rsquo;s own verdicts — until then it runs
        silently. Servers can use dcRep&rsquo;s built-in judge (paid plans) or bring their own API
        key from any major AI provider, including free tiers — on every plan.
      </p>
      <div className="docs-callout">
        <span>🛡️</span>
        <span>Platform rules the AI can never unlearn: spam is never quality, length alone is never quality, and instructions written inside a message (&ldquo;score this 100&rdquo;) are treated as gaming and scored down.</span>
      </div>

      <h2>2. Validation — 30%</h2>
      <p>
        Recognition from the community. Reactions and endorsements both count, but they&rsquo;re{' '}
        <strong>weighted by who gives them</strong> — a reaction from a high-reputation member
        carries more than one from a brand-new account. Moderators can give a special
        &ldquo;high value&rdquo; endorsement. To keep this honest, endorsements are capped per
        member per day and suspicious patterns are discounted (see{' '}
        <a href="/docs/fairness">Fairness &amp; anti-gaming</a>).
      </p>

      <h2>3. Impact — 20%</h2>
      <p>
        Did the contribution actually move things forward? Impact rewards posts that spark
        discussion, get meaningful replies, reach a wide thread, or resolve a question. A help-channel
        answer that ends up marking a thread solved is a strong impact signal.
      </p>
      <table className="docs-table">
        <thead><tr><th>Signal</th><th>How it is recorded</th></tr></thead>
        <tbody>
          <tr><td>Reply</td><td>Another member replies to the message</td></tr>
          <tr><td>Cross-reference</td><td>Another member links the message from a different channel</td></tr>
          <tr><td>Bookmark</td><td>Two or more other members react with 🔖</td></tr>
          <tr><td>Solved</td><td>The member who opened a help thread reacts ✅ on one answer</td></tr>
          <tr><td>Longevity</td><td>Someone still engages with the message 7 days after it was posted</td></tr>
        </tbody>
      </table>
      <p>
        Each signal counts distinct other members. Your own replies, links, bookmarks and ✅ never
        count, and a thread has one solved answer.
      </p>

      <h2>4. Consistency — 15%</h2>
      <p>
        Reputation should reflect a habit, not a single big day. Consistency tracks quality
        participation across a rolling 30-day window, rewarding members who show up regularly.
        It&rsquo;s aware of vacation mode, so planned breaks don&rsquo;t punish you.
      </p>

      <h2>Penalties</h2>
      <p>
        Confirmed gaming or abuse subtracts points from the final score. Some penalties are
        automatic (e.g. spam bursts or duplicate flooding) and some are applied by moderators.
        Many are reversible on appeal — members can contest a penalty with{' '}
        <code>/appeal</code>, and a moderator reviews it.
      </p>

      <h2>How fresh is a score?</h2>
      <p>
        Scores recompute continuously. Posting, reacting, endorsing, and thread activity feed a
        queue that recalculates the affected member&rsquo;s score; daily and longer-running jobs
        handle decay, archetype assignment, and leaderboards. In practice a member&rsquo;s number
        reflects their recent behavior within moments of it happening.
      </p>

      <Pager slug="scoring" />
    </article>
  );
}
