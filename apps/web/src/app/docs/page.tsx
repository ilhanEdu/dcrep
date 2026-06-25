import { Pager } from './Pager';

export const metadata = { title: 'Introduction' };

export default function DocsIntro() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Documentation</span>
      <h1>What is dcRep?</h1>
      <p className="lead">
        dcRep is a reputation layer for Discord. It scores members on the{' '}
        <strong>quality of what they contribute</strong> — helpful answers, useful resources,
        showcased work, and consistent participation — rather than raw message volume.
      </p>

      <p>
        It runs as a passive bot plus a web app. The bot watches your server&rsquo;s public
        activity, scores contributions against a transparent model, assigns reputation{' '}
        <strong>tiers</strong> (optionally mapped to Discord roles), and surfaces public profiles
        and leaderboards on the web. There&rsquo;s nothing for members to click — reputation is
        earned simply by participating well.
      </p>

      <h2>Why volume-based reputation fails</h2>
      <p>
        Most &ldquo;activity&rdquo; metrics reward whoever talks the most. That advantages spam
        and chit-chat over the person who quietly writes the one answer everybody needed. dcRep
        is designed to invert that: a single high-signal post can outweigh a hundred one-word
        replies.
      </p>

      <h2>The four things dcRep measures</h2>
      <p>Every score is built from four components, each capturing a different kind of value:</p>
      <table className="docs-table">
        <thead>
          <tr><th>Component</th><th>Weight</th><th>What it rewards</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Quality</strong></td><td>35%</td><td>Substance of the message itself — depth, code, links, structure, channel fit</td></tr>
          <tr><td><strong>Validation</strong></td><td>30%</td><td>Recognition from others — reactions and endorsements, weighted by who gives them</td></tr>
          <tr><td><strong>Impact</strong></td><td>20%</td><td>Whether a contribution actually helped — replies, reach, solved threads</td></tr>
          <tr><td><strong>Consistency</strong></td><td>15%</td><td>Showing up with quality over time, not in one burst</td></tr>
        </tbody>
      </table>
      <p>
        See <a href="/docs/scoring">How scoring works</a> for the full formula and{' '}
        <a href="/docs/tiers">Tiers &amp; decay</a> for how scores map to standing.
      </p>

      <div className="docs-callout">
        <span>💡</span>
        <span>
          dcRep only ever reads <strong>public</strong> server activity that the bot has been
          given access to. It never reads DMs, and members can opt out at any time — see{' '}
          <a href="/docs/privacy">Privacy &amp; your data</a>.
        </span>
      </div>

      <h2>Where to go next</h2>
      <ul>
        <li><a href="/docs/quickstart">Add dcRep to your server</a> — the 5-minute setup.</li>
        <li><a href="/docs/scoring">How scoring works</a> — the model in detail.</li>
        <li><a href="/docs/commands">Slash commands</a> — everything members and mods can run.</li>
        <li><a href="/docs/faq">FAQ</a> — quick answers to common questions.</li>
      </ul>

      <Pager slug="" />
    </article>
  );
}
