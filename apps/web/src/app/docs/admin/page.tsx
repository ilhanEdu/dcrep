import { Pager } from '../Pager';

export const metadata = { title: 'For admins & mods' };

export default function Admin() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Using dcRep</span>
      <h1>For admins &amp; mods</h1>
      <p className="lead">
        The web dashboard is where you configure dcRep, review flags, and keep an eye on your
        server&rsquo;s reputation health. Access follows your live Discord permissions — if you
        lose a role, your access updates automatically.
      </p>

      <h2>Moderator tools</h2>
      <ul>
        <li><strong>Flag review queue.</strong> Pending anti-gaming flags with their evidence. Confirm or dismiss each one, with a reason.</li>
        <li><strong>Member browser.</strong> Search any member and inspect their full score breakdown and contribution history.</li>
        <li><strong>Reports.</strong> Generate weekly activity summaries and a log of moderator actions.</li>
        <li><strong>In-Discord actions.</strong> <code>/mod endorse</code>, <code>/mod penalty</code>, and <code>/mod review</code> for quick moderation without leaving chat.</li>
      </ul>

      <h2>Admin configuration</h2>
      <ul>
        <li><strong>Channel types.</strong> Assign each channel a role in scoring (help, showcase, resources, discussion, off-topic) or exclude it entirely.</li>
        <li><strong>Scoring weights.</strong> Nudge the component weights within bounded ranges to match your community&rsquo;s culture (available on paid plans).</li>
        <li><strong>Tier thresholds &amp; roles.</strong> Adjust where tiers begin and map them to Discord roles.</li>
        <li><strong>Decay rate.</strong> Choose how quickly inactive scores drift down.</li>
        <li><strong>Audit log.</strong> A complete, tamper-proof history of every admin and mod action.</li>
      </ul>

      <h2>The danger zone</h2>
      <p>
        Destructive actions are deliberately slow and reversible-by-default. Resetting score
        history runs on a <strong>24-hour delay</strong> with an automatic data export first, so an
        accidental click can be undone. Removing dcRep stops scoring immediately, and its data is
        cleaned up afterward under the retention policy (see{' '}
        <a href="/docs/privacy">Privacy &amp; your data</a>).
      </p>

      <h2>Health &amp; resilience</h2>
      <p>
        dcRep is built to keep running through hiccups. If Discord has an outage, events are
        queued durably and replayed when the connection returns, so scoring catches up rather than
        losing data. A health endpoint and background heartbeats let you monitor that the bot and
        its workers are alive.
      </p>

      <Pager slug="admin" />
    </article>
  );
}
