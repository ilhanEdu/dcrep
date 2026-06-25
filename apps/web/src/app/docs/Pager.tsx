import { hrefFor, pagerFor } from './nav';

/** Prev/next footer links, GitBook-style. */
export function Pager({ slug }: { slug: string }) {
  const { prev, next } = pagerFor(slug);
  return (
    <div className="docs-pager">
      {prev ? (
        <a href={hrefFor(prev.slug)}>
          <small>← Previous</small>
          <span>{prev.title}</span>
        </a>
      ) : (
        <span />
      )}
      {next && (
        <a className="docs-pager-next" href={hrefFor(next.slug)}>
          <small>Next →</small>
          <span>{next.title}</span>
        </a>
      )}
    </div>
  );
}
