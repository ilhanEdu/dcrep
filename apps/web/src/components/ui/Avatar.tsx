/**
 * Member avatar. Renders the real Discord profile picture when the member has
 * one; otherwise a deterministic gradient with initials. Server-safe (no JS).
 */

import { avatarStyle, avatarUrl, initials } from '@/lib/display';

export function Avatar({
  id,
  username,
  avatar,
  size = 38,
  radius = 11,
}: {
  id: string;
  username: string;
  avatar?: string | null;
  size?: number;
  radius?: number;
}) {
  const url = avatarUrl(id, avatar, size * 2);
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={username}
        width={size}
        height={size}
        style={{ width: size, height: size, borderRadius: radius, objectFit: 'cover', flex: 'none', display: 'block' }}
      />
    );
  }
  return (
    <span
      className="display"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: Math.round(size * 0.34),
        flex: 'none',
        ...avatarStyle(id),
      }}
    >
      {initials(username)}
    </span>
  );
}
