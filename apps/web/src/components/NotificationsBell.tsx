'use client';

/**
 * Notifications bell (§5.18). Fetches the unread count + recent notifications,
 * shows a dropdown, and marks everything read when opened.
 */

import { useEffect, useRef, useState } from 'react';

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string | null;
  read: boolean;
  createdAt: string;
}

export function NotificationsBell() {
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await fetch('/api/notifications');
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.items ?? []);
      setUnread(data.unread ?? 0);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setUnread(0);
      await fetch('/api/notifications', { method: 'POST' });
    }
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="btn btn-ghost" onClick={toggle} aria-label="Notifications" style={{ padding: '9px 11px', position: 'relative' }}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span
            className="mono"
            style={{ position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, padding: '0 4px', borderRadius: 999, background: 'var(--bad)', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div
          className="card"
          style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 320, maxHeight: 420, overflowY: 'auto', padding: 8, zIndex: 50 }}
        >
          <div className="eyebrow" style={{ padding: '8px 10px' }}>Notifications</div>
          {items.length === 0 ? (
            <div style={{ color: 'var(--text-3)', fontSize: 13, padding: 16, textAlign: 'center' }}>You&apos;re all caught up.</div>
          ) : (
            items.map((n) => (
              <div key={n.id} style={{ padding: '10px 10px', borderRadius: 10, background: n.read ? 'transparent' : 'var(--surface-2)' }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{n.title}</div>
                {n.body && <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 2 }}>{n.body}</div>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
