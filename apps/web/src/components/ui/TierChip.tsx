import type { Tier } from '@dcrep/shared';
import { tierColorVar, tierLabel } from '../../lib/display';

/** Pill showing a member's tier in its palette color. */
export function TierChip({ tier }: { tier: Tier }) {
  const color = tierColorVar(tier);
  return (
    <span
      className="chip"
      style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
    >
      <span className="dot" />
      {tierLabel(tier)}
    </span>
  );
}
