/**
 * HeroLoop — the homepage hero animation.
 *
 * Tells the product's one-sentence claim in four beats: two messages arrive,
 * only the substantive one earns quality, the components assemble into a score,
 * and the member climbs the leaderboard.
 *
 * Built to loop seamlessly: the last 15 frames fade back to the first frame's
 * state, so the <video loop> has no visible seam.
 */

import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,

} from 'remotion';
import { C, FONT, RADIUS, tierFor } from './theme';

export const HERO_FPS = 30;
export const HERO_DURATION = 300; // 10s
export const HERO_WIDTH = 1080;
export const HERO_HEIGHT = 900;

/** Eased 0→1 over a window, clamped at both ends. */
const ramp = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

// ─── Chrome ──────────────────────────────────────────────────

function Panel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: RADIUS.lg,
        padding: 28,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontFamily: FONT.mono,
        fontSize: 15,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: C.text3,
      }}
    >
      {children}
    </div>
  );
}

// ─── Beat 1: messages arrive ─────────────────────────────────

function Message({
  author,
  avatarColor,
  body,
  code,
  appearAt,
  verdict,
  verdictAt,
}: {
  author: string;
  avatarColor: string;
  body: string;
  code?: string;
  appearAt: number;
  verdict?: { label: string; color: string; score: string };
  verdictAt: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame: frame - appearAt, fps, config: { damping: 200 } });
  const y = interpolate(enter, [0, 1], [18, 0]);

  const verdictIn = spring({
    frame: frame - verdictAt,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  return (
    <div
      style={{
        opacity: enter,
        transform: `translateY(${y}px)`,
        display: 'flex',
        gap: 14,
        alignItems: 'flex-start',
        marginBottom: 18,
      }}
    >
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: avatarColor,
          flexShrink: 0,
        }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 19, color: C.text }}>
            {author}
          </span>
          {verdict && (
            <span
              style={{
                opacity: verdictIn,
                transform: `scale(${interpolate(verdictIn, [0, 1], [0.85, 1])})`,
                fontFamily: FONT.mono,
                fontSize: 13,
                padding: '3px 10px',
                borderRadius: 999,
                color: verdict.color,
                background: `${verdict.color}22`,
                border: `1px solid ${verdict.color}44`,
                whiteSpace: 'nowrap',
              }}
            >
              {verdict.label} · {verdict.score}
            </span>
          )}
        </div>
        <div style={{ fontFamily: FONT.sans, fontSize: 18, color: C.text2, lineHeight: 1.5 }}>
          {body}
        </div>
        {code && (
          <div
            style={{
              marginTop: 10,
              fontFamily: FONT.mono,
              fontSize: 15,
              color: C.text2,
              background: C.bg,
              border: `1px solid ${C.border}`,
              borderRadius: RADIUS.sm,
              padding: '10px 13px',
              whiteSpace: 'pre',
            }}
          >
            {code}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Beat 2: components assemble ─────────────────────────────

const COMPONENTS = [
  { key: 'Q', label: 'Quality', weight: '35%', value: 86, color: C.accent },
  { key: 'V', label: 'Validation', weight: '30%', value: 71, color: C.accent2 },
  { key: 'I', label: 'Impact', weight: '20%', value: 64, color: C.good },
  { key: 'C', label: 'Consistency', weight: '15%', value: 78, color: C.warn },
] as const;

function ComponentBar({
  c,
  index,
  startAt,
}: {
  c: (typeof COMPONENTS)[number];
  index: number;
  startAt: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const begin = startAt + index * 7;

  const enter = spring({ frame: frame - begin, fps, config: { damping: 200 } });
  const fill = ramp(frame, begin + 4, begin + 30);
  const shown = Math.round(c.value * fill);

  return (
    <div style={{ opacity: enter, transform: `translateY(${interpolate(enter, [0, 1], [12, 0])}px)` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 9 }}>
        <span
          style={{
            fontFamily: FONT.mono,
            fontWeight: 700,
            fontSize: 15,
            width: 27,
            height: 27,
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: c.color,
            background: `${c.color}26`,
          }}
        >
          {c.key}
        </span>
        <span style={{ fontFamily: FONT.sans, fontSize: 16, color: C.text2, flex: 1 }}>
          {c.label}
        </span>
        <span style={{ fontFamily: FONT.mono, fontSize: 14, color: C.text3 }}>×{c.weight}</span>
        <span
          style={{
            fontFamily: FONT.mono,
            fontWeight: 700,
            fontSize: 17,
            color: C.text,
            width: 34,
            textAlign: 'right',
          }}
        >
          {shown}
        </span>
      </div>
      <div style={{ height: 7, borderRadius: 999, background: C.surface3, overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${c.value * fill}%`,
            borderRadius: 999,
            background: c.color,
          }}
        />
      </div>
    </div>
  );
}

// ─── Beat 3: the score ───────────────────────────────────────

function ScoreDial({ startAt }: { startAt: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame: frame - startAt, fps, config: { damping: 200 } });
  const t = ramp(frame, startAt + 6, startAt + 54);
  // Ease-out so the counter decelerates into its final value.
  const eased = 1 - Math.pow(1 - t, 3);
  const score = Math.round(766 * eased);
  const tier = tierFor(score);

  return (
    <div style={{ opacity: enter, textAlign: 'center' }}>
      <Eyebrow>Reputation</Eyebrow>
      <div
        style={{
          fontFamily: FONT.mono,
          fontWeight: 700,
          fontSize: 104,
          lineHeight: 1.05,
          color: C.text,
          letterSpacing: '-0.03em',
          marginTop: 6,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {score}
        <span style={{ fontSize: 34, color: C.text3 }}>/1000</span>
      </div>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 9,
          marginTop: 10,
          padding: '8px 18px',
          borderRadius: 999,
          background: `${tier.color}1f`,
          border: `1px solid ${tier.color}4d`,
        }}
      >
        <span style={{ width: 9, height: 9, borderRadius: 999, background: tier.color }} />
        <span
          style={{
            fontFamily: FONT.display,
            fontWeight: 700,
            fontSize: 21,
            color: tier.color,
          }}
        >
          {tier.name}
        </span>
      </div>
    </div>
  );
}

// ─── Beat 4: leaderboard ─────────────────────────────────────

const BOARD = [
  { rank: 1, name: 'you', score: 766, tier: 'Expert', color: '#9b7fe0', highlight: true },
  { rank: 2, name: 'jaywhale', score: 612, tier: 'Veteran', color: '#d8a44e' },
  { rank: 3, name: '0xmaxi', score: 431, tier: 'Trusted', color: '#57b06f' },
  { rank: 4, name: 'mev.eth', score: 278, tier: 'Regular', color: '#3fb4a3' },
];

function BoardRow({ row, index, startAt }: { row: (typeof BOARD)[number]; index: number; startAt: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const begin = startAt + index * 6;
  const enter = spring({ frame: frame - begin, fps, config: { damping: 200 } });

  return (
    <div
      style={{
        opacity: enter,
        transform: `translateX(${interpolate(enter, [0, 1], [26, 0])}px)`,
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '15px 18px',
        borderRadius: RADIUS.md,
        background: row.highlight ? `${row.color}14` : 'transparent',
        border: `1px solid ${row.highlight ? `${row.color}3d` : 'transparent'}`,
        marginBottom: 6,
      }}
    >
      <span
        style={{
          fontFamily: FONT.mono,
          fontSize: 17,
          color: row.highlight ? row.color : C.text3,
          width: 20,
        }}
      >
        {row.rank}
      </span>
      <span
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          background: row.highlight ? row.color : C.surface3,
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontFamily: FONT.display,
          fontWeight: 700,
          fontSize: 19,
          color: C.text,
          flex: 1,
        }}
      >
        {row.name}
      </span>
      <span style={{ fontFamily: FONT.sans, fontSize: 15, color: row.color }}>{row.tier}</span>
      <span
        style={{
          fontFamily: FONT.mono,
          fontWeight: 700,
          fontSize: 20,
          color: C.text,
          width: 56,
          textAlign: 'right',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {row.score}
      </span>
    </div>
  );
}

// ─── Composition ─────────────────────────────────────────────

export function HeroLoop() {
  const frame = useCurrentFrame();

  // Seamless loop: fade the whole frame out over the final beats and back in at
  // the very start, so <video loop> has no visible cut.
  const loopFade = interpolate(
    frame,
    [0, 10, HERO_DURATION - 18, HERO_DURATION],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  // The two panels cross-fade: messages lead, then score + board take over.
  const stageOut = ramp(frame, 118, 140);
  const stageIn = ramp(frame, 130, 152);

  return (
    <AbsoluteFill style={{ background: C.bg, opacity: loopFade }}>
      {/* Ambient brand glow — mirrors the site's .glow treatment. */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(680px 420px at 78% 12%, ${C.accentSoft}, transparent 70%)`,
        }}
      />

      {/* Both stages are full-frame overlays so they can cross-fade in place.
          Deliberately NOT <Sequence>: Sequence rewrites useCurrentFrame() to be
          sequence-relative (so absolute cue frames silently never fire) and
          wraps children in its own AbsoluteFill (which ignores this padding). */}
      <AbsoluteFill style={{ padding: 56, justifyContent: 'center' }}>
        {/* ── Beats 1–2: the channel ── */}
        {stageOut < 1 && (
          <div style={{ opacity: 1 - stageOut, transform: `translateY(${-stageOut * 26}px)` }}>
            <Panel>
              <div style={{ marginBottom: 22 }}>
                <Eyebrow># help</Eyebrow>
              </div>

              <Message
                author="drifter"
                avatarColor={C.surface3}
                body="gm"
                appearAt={8}
                verdictAt={30}
                verdict={{ label: 'low effort', color: C.text3, score: '8' }}
              />

              <Message
                author="satoshi.eth"
                avatarColor={C.accent}
                body="You're hitting the pool limit — set max connections per instance, not per request:"
                code={'postgres(url, {\n  max: 10,\n  prepare: false,\n})'}
                appearAt={44}
                verdictAt={82}
                verdict={{ label: 'substantive', color: C.good, score: '86' }}
              />
            </Panel>
          </div>
        )}

        {/* ── Beats 3–4: the score it produces ── */}
        {stageIn > 0 && (
          <AbsoluteFill
            style={{
              padding: 56,
              justifyContent: 'center',
              opacity: stageIn,
              transform: `translateY(${(1 - stageIn) * 26}px)`,
            }}
          >
            <Panel style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
                <div style={{ flex: 1, display: 'grid', gap: 17 }}>
                  {COMPONENTS.map((c, i) => (
                    <ComponentBar key={c.key} c={c} index={i} startAt={142} />
                  ))}
                </div>
                <div style={{ width: 280 }}>
                  <ScoreDial startAt={168} />
                </div>
              </div>
            </Panel>

            <Panel style={{ paddingTop: 22, paddingBottom: 22 }}>
              <div style={{ marginBottom: 16 }}>
                <Eyebrow>Top reputation</Eyebrow>
              </div>
              {BOARD.map((row, i) => (
                <BoardRow key={row.name} row={row} index={i} startAt={228} />
              ))}
            </Panel>
          </AbsoluteFill>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
