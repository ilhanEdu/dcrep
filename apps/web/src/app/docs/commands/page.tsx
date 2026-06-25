import { Pager } from '../Pager';

export const metadata = { title: 'Slash commands' };

const MEMBER: [string, string][] = [
  ['/profile [user]', 'Show a member&rsquo;s full reputation profile — score, tier, breakdown, archetype, badges. Defaults to you.'],
  ['/myrep', 'A quick look at your own current score and tier.'],
  ['/rep [user]', 'A compact reputation summary for yourself or another member.'],
  ['/leaderboard [type]', 'Show a server leaderboard — top reputation, helpers, researchers, most endorsed, rising stars, and more.'],
  ['/endorse &lt;user&gt; [reason]', 'Vouch for another member&rsquo;s contribution. Capped per day and weighted by your own standing.'],
  ['/appeal &lt;reason&gt;', 'Contest an active penalty; a moderator reviews it.'],
  ['/vacation &lt;on/off&gt;', 'Pause score decay while you&rsquo;re away.'],
  ['/opt-out &lt;on/off&gt;', 'Opt out of (or back into) public reputation — see Privacy.'],
  ['/modflag &lt;user&gt; &lt;type&gt;', 'Report a member to the moderators for review.'],
];

const MOD: [string, string][] = [
  ['/mod endorse &lt;user&gt; [reason]', 'Give a high-value moderator endorsement.'],
  ['/mod penalty &lt;user&gt; &lt;amount&gt; &lt;reason&gt;', 'Apply a manual penalty.'],
  ['/mod review', 'List pending anti-gaming flags awaiting a decision.'],
];

const ADMIN: [string, string][] = [
  ['/admin status', 'A snapshot of your server&rsquo;s reputation health.'],
  ['/admin config', 'A link to the configuration dashboard on the web.'],
];

function Table({ rows }: { rows: [string, string][] }) {
  return (
    <table className="docs-table">
      <thead><tr><th>Command</th><th>What it does</th></tr></thead>
      <tbody>
        {rows.map(([cmd, desc]) => (
          <tr key={cmd}>
            <td><code dangerouslySetInnerHTML={{ __html: cmd }} /></td>
            <td dangerouslySetInnerHTML={{ __html: desc }} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Commands() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Using dcRep</span>
      <h1>Slash commands</h1>
      <p className="lead">
        Everything you can do from inside Discord. Most replies are private (only you see them);
        leaderboards and profiles can be posted publicly.
      </p>

      <h2>For everyone</h2>
      <Table rows={MEMBER} />

      <h2>For moderators</h2>
      <p>These require the appropriate moderator permission in your server.</p>
      <Table rows={MOD} />

      <h2>For admins</h2>
      <p>These require the <em>Manage Server</em> permission.</p>
      <Table rows={ADMIN} />

      <div className="docs-callout">
        <span>💡</span>
        <span>Newly added commands can take up to an hour to appear across Discord while they propagate. If you don&rsquo;t see them right away, give it a little time.</span>
      </div>

      <Pager slug="commands" />
    </article>
  );
}
