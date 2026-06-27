import { Pager } from '../Pager';

export const metadata = { title: 'Tiers & decay' };

const TIERS: [string, string, string][] = [
  ['Observer', '0', 'Just arrived, or watching more than posting'],
  ['Contributor', '100', 'Starting to add value regularly'],
  ['Regular', '250', 'A dependable, recognized participant'],
  ['Trusted', '400', 'Consistently helpful and well-regarded'],
  ['Veteran', '550', 'A long-standing, high-signal member'],
  ['Expert', '720', 'A go-to authority in the community'],
  ['Legend', '870', 'The very top of the server'],
];

export default function Tiers() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">How it works</span>
      <h1>Tiers &amp; decay</h1>
      <p className="lead">
        A score is a number; a <strong>tier</strong> is what that number means at a glance. dcRep
        maps the 0&ndash;1000 scale onto seven named tiers, and can mirror them as Discord roles.
      </p>

      <h2>The seven tiers</h2>
      <p>These are the default thresholds. Admins can adjust them per server.</p>
      <table className="docs-table">
        <thead>
          <tr><th>Tier</th><th>Score from</th><th>Roughly means</th></tr>
        </thead>
        <tbody>
          {TIERS.map(([name, min, desc]) => (
            <tr key={name}><td><strong>{name}</strong></td><td>{min}</td><td>{desc}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>Tiers as Discord roles</h2>
      <p>
        During setup you can map each tier to a role in your server. When a member crosses a
        threshold, dcRep updates their role automatically and (if enabled) sends them a direct
        message about the change. If dcRep can&rsquo;t manage a role because of Discord permission
        ordering, it skips it gracefully rather than erroring — so make sure the bot&rsquo;s role
        sits above any roles it needs to assign.
      </p>

      <h2>Decay — why scores drift down</h2>
      <p>
        Reputation reflects <em>current</em> standing, so it fades during long inactivity rather
        than being banked forever. Decay is gentle and predictable:
      </p>
      <ul>
        <li><strong>Grace period.</strong> Nothing decays until a member has been inactive for about two weeks — short breaks cost nothing.</li>
        <li><strong>Gradual.</strong> After that, a small fixed amount comes off each day. Admins can tune how aggressive this is.</li>
        <li><strong>Floor protection.</strong> Decay won&rsquo;t erase hard-won standing entirely; established members are protected from dropping all the way down from a single absence.</li>
        <li><strong>Vacation aware.</strong> Turn on vacation mode with <code>/vacation</code> and decay pauses until you&rsquo;re back.</li>
      </ul>

      <div className="docs-callout">
        <span>💡</span>
        <span>Decay only nudges scores toward reality during absence — it can&rsquo;t be &ldquo;farmed&rdquo; the way constant low-effort posting games volume metrics. The way back up is simply to contribute again.</span>
      </div>

      <Pager slug="tiers" />
    </article>
  );
}
