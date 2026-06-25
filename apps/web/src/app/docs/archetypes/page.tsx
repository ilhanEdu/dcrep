import { Pager } from '../Pager';

export const metadata = { title: 'Archetypes & badges' };

const ARCHETYPES: [string, string][] = [
  ['Helper', 'Answers questions and gets threads marked solved'],
  ['Researcher', 'Shares resources, links, and long-form depth'],
  ['Builder', 'Showcases work and shares code'],
  ['Curator', 'Surfaces and organizes useful references'],
  ['Mentor', 'Endorses others and guides newcomers'],
  ['Connector', 'Sparks discussion and links ideas across channels'],
  ['Anchor', 'A consistent, long-lived presence'],
];

export default function Archetypes() {
  return (
    <article className="docs-prose">
      <span className="eyebrow">How it works</span>
      <h1>Archetypes &amp; badges</h1>
      <p className="lead">
        Two people can reach the same score in completely different ways. Archetypes and badges
        capture the <strong>character</strong> of someone&rsquo;s contribution, not just its size.
      </p>

      <h2>Archetypes</h2>
      <p>
        An archetype is the <em>style</em> of contribution a member is known for. dcRep assigns one{' '}
        <strong>primary</strong> archetype plus up to two secondary ones, based on the kind of
        activity that earns them score, and refreshes them periodically as patterns shift.
      </p>
      <table className="docs-table">
        <thead><tr><th>Archetype</th><th>The kind of member who earns it</th></tr></thead>
        <tbody>
          {ARCHETYPES.map(([name, desc]) => (
            <tr key={name}><td><strong>{name}</strong></td><td>{desc}</td></tr>
          ))}
        </tbody>
      </table>
      <p>
        Archetypes are descriptive, never restrictive — they don&rsquo;t change how you&rsquo;re
        scored. They simply tell the story of how someone shows up, and appear on public profiles.
      </p>

      <h2>Badges</h2>
      <p>
        Badges are one-time achievements awarded the moment a member meets a milestone — things
        like answering a string of help questions, reaching a tier, or sustaining a long streak.
        Once earned, a badge is kept and displayed on the member&rsquo;s profile. They&rsquo;re a
        lightweight way to recognize specific accomplishments alongside the headline score.
      </p>

      <Pager slug="archetypes" />
    </article>
  );
}
