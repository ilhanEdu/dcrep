/**
 * Ranked breakdown rows with a proportional fill behind each label.
 *
 * The bar is the encoding people actually read; the number confirms it. Fills
 * are one hue at fixed opacity — length carries magnitude, so nothing depends
 * on telling colours apart. Server-renderable: the entrance animation is pure
 * CSS, keyed off the --i index each row sets.
 */

export interface BarItem {
  label: string;
  value: number;
  /** Optional secondary figure shown muted to the right of the value. */
  hint?: string;
}

interface BarListProps {
  items: BarItem[];
  empty: string;
  /** Appended to the row title attribute, e.g. "visitors". */
  unit?: string;
}

export function BarList({ items, empty, unit = '' }: BarListProps) {
  if (items.length === 0) {
    return <div style={{ padding: '18px 14px', fontSize: 13, color: 'var(--text-3)' }}>{empty}</div>;
  }

  // Scale against the largest row rather than the total: these lists are
  // top-N slices, so a share-of-total bar would be misleadingly short.
  const max = Math.max(...items.map((i) => i.value), 1);

  return (
    <div>
      {items.map((item, i) => (
        <div
          key={item.label}
          className="bar-row"
          style={{ '--i': i } as React.CSSProperties}
          title={`${item.label} — ${item.value.toLocaleString()}${unit ? ` ${unit}` : ''}`}
        >
          <div
            className="bar-fill"
            style={{ width: `${(item.value / max) * 100}%`, '--i': i } as React.CSSProperties}
            aria-hidden
          />
          <span className="bar-label">{item.label}</span>
          <span className="bar-value">
            {item.hint && <span style={{ color: 'var(--text-3)', marginRight: 8 }}>{item.hint}</span>}
            {item.value.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}
