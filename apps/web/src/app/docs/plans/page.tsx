import { Pager } from '../Pager';

export const metadata = { title: 'Plans & limits' };

const PLANS: [string, string, string, string][] = [
  ['Free', '$0', 'Up to 500 members', 'Core scoring, tiers, profiles, leaderboards'],
  ['Community', '$19/mo', 'Up to 5,000 members', 'Adds custom weights, anti-gaming dashboard, data export'],
  ['Pro', '$49/mo', 'Up to 50,000 members', 'Everything in Community, plus priority support'],
  ['Enterprise', '$199/mo', 'Unlimited members', 'Everything in Pro at any scale'],
];

export default function Plans() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Reference</span>
      <h1>Plans &amp; limits</h1>
      <p className="lead">
        dcRep&rsquo;s scoring works the same on every plan. Paid tiers raise the member ceiling and
        unlock advanced configuration and tooling for larger communities.
      </p>

      <table className="docs-table">
        <thead><tr><th>Plan</th><th>Price</th><th>Members</th><th>Highlights</th></tr></thead>
        <tbody>
          {PLANS.map(([name, price, members, highlights]) => (
            <tr key={name}>
              <td><strong>{name}</strong></td><td>{price}</td><td>{members}</td><td>{highlights}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>What unlocks on paid plans</h2>
      <ul>
        <li><strong>Custom scoring weights</strong> — tune the component balance to your community.</li>
        <li><strong>Anti-gaming dashboard</strong> — the full flag review queue and evidence.</li>
        <li><strong>Data export</strong> — download server-wide reputation data.</li>
        <li><strong>Priority support</strong> — on Pro and Enterprise.</li>
      </ul>

      <h2>Changing plans</h2>
      <p>
        Upgrade or downgrade any time from the billing page in the admin dashboard. Downgrading
        never deletes data — advanced features simply lock until you upgrade again, and your scores
        and history are preserved.
      </p>

      <div className="docs-callout">
        <span>💡</span>
        <span>See the live <a href="/pricing">pricing page</a> for the current comparison and to get started.</span>
      </div>

      <Pager slug="plans" />
    </article>
  );
}
