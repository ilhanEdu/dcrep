/**
 * Contextual tab nav for a server's dashboard / mod / admin areas. Tabs are
 * shown based on the caller's access level.
 */

interface ServerNavProps {
  serverId: string;
  serverName: string;
  active: 'dashboard' | 'mod' | 'admin' | 'recognize';
  isMod: boolean;
  isAdmin: boolean;
}

export function ServerNav({ serverId, serverName, active, isMod, isAdmin }: ServerNavProps) {
  return (
    <header style={{ marginBottom: 20 }}>
      <div className="eyebrow">{serverName}</div>
      <nav className="tabs" style={{ marginTop: 10 }}>
        <a className="tab" aria-current={active === 'dashboard' ? 'page' : undefined} href={`/dashboard/${serverId}`}>
          My standing
        </a>
        {isMod && (
          <a className="tab" aria-current={active === 'recognize' ? 'page' : undefined} href={`/dashboard/${serverId}/recognize`}>
            Recognize
          </a>
        )}
        {isMod && (
          <a className="tab" aria-current={active === 'mod' ? 'page' : undefined} href={`/dashboard/${serverId}/mod`}>
            Moderation
          </a>
        )}
        {isAdmin && (
          <a className="tab" aria-current={active === 'admin' ? 'page' : undefined} href={`/dashboard/${serverId}/admin`}>
            Admin
          </a>
        )}
        <a className="tab" href={`/s/${serverId}/leaderboard`}>Leaderboard</a>
      </nav>
    </header>
  );
}
