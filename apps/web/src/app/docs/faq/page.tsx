import { Pager } from '../Pager';

export const metadata = { title: 'FAQ' };

const FAQ: [string, React.ReactNode][] = [
  [
    'Do members have to give each other rep before it works?',
    <>No. Scoring is automatic and passive. The largest component (Quality) comes from the messages
    themselves, so people earn reputation just by contributing well — endorsements and reactions
    add to the score but are never required to start.</>,
  ],
  [
    'When I add the bot, does it score everyone right away?',
    <>It scores everyone <strong>after an admin completes the setup wizard</strong>. At that point
    dcRep backfills roughly the last 30 days of public history and gives each active member a
    starting score. Before setup is finished, nothing is scored. See{' '}
    <a href="/docs/quickstart">Add dcRep to your server</a>.</>,
  ],
  [
    'Does dcRep read private messages?',
    <>Never. It only reads public activity in channels the bot can access on servers where
    it&rsquo;s installed. See <a href="/docs/privacy">Privacy &amp; your data</a>.</>,
  ],
  [
    'Can the score be gamed?',
    <>It&rsquo;s actively defended. A dedicated engine detects reaction trading, endorsement rings,
    sybil accounts, spam, duplication, flooding, and moderator abuse, and discounts or penalizes
    them. See <a href="/docs/fairness">Fairness &amp; anti-gaming</a>.</>,
  ],
  [
    'Why did my score go down even though I didn&rsquo;t do anything?',
    <>That&rsquo;s decay. After about two weeks of inactivity, scores drift down gently to reflect
    current standing. Turn on <code>/vacation</code> before a planned break to pause it.</>,
  ],
  [
    'I think a penalty was a mistake — what can I do?',
    <>Run <code>/appeal</code> with your reasoning. A moderator reviews it, and reversible penalties
    are undone if the appeal succeeds.</>,
  ],
  [
    'Is dcRep free?',
    <>There&rsquo;s a free tier that covers core scoring for smaller servers. Larger communities and
    advanced configuration are on paid plans — see <a href="/docs/plans">Plans &amp; limits</a>.</>,
  ],
  [
    'Can I leave and keep my reputation?',
    <>Yes. Leaving a server preserves your standing in case you come back. Data is only fully
    removed if dcRep is removed from the server or you request deletion.</>,
  ],
];

export default function Faq() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">Reference</span>
      <h1>Frequently asked questions</h1>

      {FAQ.map(([q, a]) => (
        <div key={q}>
          <h3>{q}</h3>
          <p>{a}</p>
        </div>
      ))}

      <Pager slug="faq" />
    </article>
  );
}
