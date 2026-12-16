// Shared pieces of the daily workspaces (Timers, Bell Work & Display, XP, East Time): one header,
// one row of tabs and a prominent class-period bar. Server components; no client state, no polling.
import Link from 'next/link'

export type Tab = [key: string, label: string, href: string]

export function WorkspaceTabs({ tabs, current, label }: { tabs: Tab[]; current: string; label: string }) {
  return <nav className="subnav" aria-label={label}>{tabs.map(([k, l, href]) => <Link key={k} href={href} prefetch={false} aria-current={k === current ? 'page' : undefined}>{l}</Link>)}</nav>
}

/** The class period every action on the page applies to, always visible, one click to change. */
export function ClassBar({ classes, current, href }: { classes: { id: string; name: string }[]; current: string; href: (id: string) => string }) {
  const cls = classes.find(c => c.id === current)
  return <div className="class-bar" role="group" aria-label="Class period">
    <span className="class-bar-label">Class period</span>
    <nav className="class-bar-list">{classes.map(c => <Link key={c.id} prefetch={false} href={href(c.id)} aria-current={c.id === current ? 'page' : undefined}>{c.name}</Link>)}</nav>
    {cls && <span className="sr-only" role="status">Selected: {cls.name}</span>}
  </div>
}

export function WorkspaceHead({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return <header className="ws-head"><div><div className="kicker">{kicker}</div><h1>{title}</h1></div>{children && <div className="ws-head-actions">{children}</div>}</header>
}

export const withC = (path: string, c?: string) => !c ? path : path + (path.includes('?') ? '&' : '?') + 'c=' + c
