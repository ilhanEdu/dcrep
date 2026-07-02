import { Pager } from '../Pager';

export const metadata = { title: 'Privacy & your data' };

export default function Privacy() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Using dcRep</span>
      <h1>Privacy &amp; your data</h1>
      <p className="lead">
        dcRep is designed to be transparent about what it sees and to put members in control of
        their own reputation data.
      </p>

      <h2>What dcRep reads</h2>
      <ul>
        <li><strong>Only public server activity</strong> in channels the bot has access to — messages, reactions, and thread participation used to compute scores.</li>
        <li><strong>Never your DMs</strong>, and never servers where dcRep isn&rsquo;t installed.</li>
        <li>Basic Discord profile details (username, avatar, IDs) needed to show profiles and map activity to the right person.</li>
      </ul>
      <p>
        Bot and webhook messages are ignored entirely, and an admin can exclude any channel from
        scoring during setup.
      </p>

      <h2>AI features</h2>
      <ul>
        <li>
          <strong>AI quality scoring:</strong> when a server enables the AI judge, substantial
          public messages may be scored by an AI model for contribution quality. The model sees the
          message text and basic context (channel type) — never your DMs, and nothing outside this
          server.
        </li>
        <li>
          <strong>AI member insights:</strong> a server&rsquo;s moderators can generate an AI
          summary of a member&rsquo;s recent public in-server activity (last 30 days) to help with
          recognition and moderation. Insights are visible to that server&rsquo;s mods only, never
          public, and never included in other members&rsquo; exports.
        </li>
        <li>
          <strong>Opting out covers AI too:</strong> opted-out members are never AI-scored and can
          never be analyzed — insight generation refuses outright.
        </li>
        <li>
          Servers may use their own AI provider (bring-your-own-key). Message text is then processed
          by that provider under the server admin&rsquo;s configuration.
        </li>
      </ul>

      <h2>Opting out</h2>
      <p>
        Any member can run <code>/opt-out</code> (or use the web settings) to leave public
        reputation. While opted out you&rsquo;re removed from leaderboards and your public profile
        is hidden. Opt back in at any time.
      </p>

      <h2>Exporting your data</h2>
      <p>
        Members can export their own reputation data, and admins can export their server&rsquo;s
        data, as a downloadable file from the dashboard (export is available on supported plans).
      </p>

      <h2>Deleting your data</h2>
      <p>
        You can request deletion from the settings page. A request is processed within{' '}
        <strong>30 days</strong>, after which your data is purged and you&rsquo;re removed from
        leaderboards. There&rsquo;s a short grace window so an accidental request can be canceled.
      </p>

      <h2>Retention at a glance</h2>
      <table className="docs-table">
        <thead><tr><th>Event</th><th>What happens</th></tr></thead>
        <tbody>
          <tr><td>Long inactivity (~90 days)</td><td>Personal details are anonymized while aggregate stats remain</td></tr>
          <tr><td>dcRep removed from a server</td><td>That server&rsquo;s data is deleted within ~30 days</td></tr>
          <tr><td>Deletion request</td><td>Processed within ~30 days, after a short grace period</td></tr>
          <tr><td>Score history reset by an admin</td><td>Runs on a 24-hour delay with an automatic export first</td></tr>
        </tbody>
      </table>

      <div className="docs-callout">
        <span>🔒</span>
        <span>Leaving a server preserves your standing in case you return; it&rsquo;s only fully removed once dcRep itself is removed or you request deletion.</span>
      </div>

      <Pager slug="privacy" />
    </article>
  );
}
