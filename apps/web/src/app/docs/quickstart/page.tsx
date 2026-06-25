import { Pager } from '../Pager';

export const metadata = { title: 'Add dcRep to your server' };

export default function Quickstart() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Getting started</span>
      <h1>Add dcRep to your server</h1>
      <p className="lead">
        Getting started takes about five minutes: invite the bot, run the setup wizard, and let
        dcRep seed everyone&rsquo;s starting score from your recent history.
      </p>

      <h2>1. Invite the bot</h2>
      <p>
        From the dcRep home page, choose <strong>Add to Discord</strong> and pick your server.
        You&rsquo;ll need the <em>Manage Server</em> permission on that server to authorize it.
        dcRep requests only the access it needs to read public activity and manage the roles you
        map to tiers.
      </p>

      <h2>2. Complete the setup wizard</h2>
      <p>
        After inviting the bot, open the web dashboard and run the setup wizard. It walks through
        five short steps:
      </p>
      <ol>
        <li><strong>Channel types</strong> — tell dcRep which channels are help, showcase, resources, discussion, announcements, or off-topic. This shapes how messages are scored, and lets you exclude channels entirely.</li>
        <li><strong>Role mapping</strong> — optionally map each reputation tier to a Discord role, so standing is reflected automatically.</li>
        <li><strong>Scoring weights</strong> — review the default component weights; you can fine-tune them within bounded ranges on supported plans.</li>
        <li><strong>Announcement channel</strong> — pick where dcRep posts weekly summaries and milestones (optional).</li>
        <li><strong>Founding members</strong> — optionally seed a few trusted members so a brand-new server isn&rsquo;t a blank slate.</li>
      </ol>

      <div className="docs-callout warn">
        <span>⚠️</span>
        <span>
          Scoring stays <strong>paused until you finish the wizard</strong>. Until setup is
          complete, dcRep quietly ignores activity — so nothing is scored against a half-configured
          server.
        </span>
      </div>

      <h2>3. The 30-day baseline</h2>
      <p>
        The moment setup completes, dcRep performs a one-time <strong>history backfill</strong>:
        it reads your server&rsquo;s public messages from roughly the last 30 days across every
        readable channel and thread, and computes a starting score for each active member. This
        means people open their first profile with a reputation that already reflects how
        they&rsquo;ve been contributing — not zero.
      </p>
      <p>
        The backfill is best-effort and respectful of Discord&rsquo;s rate limits, so on a large,
        busy server it may take a little while and will only cover channels the bot can read.
      </p>

      <h2>4. From there, it&rsquo;s automatic</h2>
      <p>
        Once the baseline is set, scores update continuously as people post, react, endorse, and
        engage in threads — and drift gently downward during long absences (see{' '}
        <a href="/docs/tiers">Tiers &amp; decay</a>). Members can check their standing any time with{' '}
        <code>/myrep</code> or <code>/profile</code>.
      </p>

      <Pager slug="quickstart" />
    </article>
  );
}
