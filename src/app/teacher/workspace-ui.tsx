// Shared pieces of the daily workspaces. The grade / class-period choice lives once, in the toolbar
// (components/navigation/shell.tsx); pages show a slim title and, where one class is required, a chooser.
// Server components; no client state, no polling.
import Link from 'next/link'
import { periodLabel } from '@/lib/scope'

export type Tab = [key: string, label: string, href: string]

export function WorkspaceTabs({ tabs, current, label }: { tabs: Tab[]; current: string; label: string }) {
  return <nav className="subnav" aria-label={label}>{tabs.map(([k, l, href]) => <Link key={k} href={href} prefetch={false} aria-current={k === current ? 'page' : undefined}>{l}</Link>)}</nav>
}

/** One line: what this page is and what it applies to. Actions sit on the right. */
export function WorkspaceHead({ title, scope, children }: { title: string; scope?: string; children?: React.ReactNode; kicker?: string }) {
  return <header className="ws-head"><h1>{title}{scope && <span className="ws-scope"> · {scope}</span>}</h1>{children && <div className="ws-head-actions">{children}</div>}</header>
}

/** Shown instead of a class-only tool while a whole grade is selected: never guesses which class period. */
export function ChooseClass({ what, classes, href }: { what: string; classes: { id: string; name: string; period?: string | null }[]; href: (id: string) => string }) {
  return <section className="panel stack choose-class" aria-label="Choose a class period">
    <p><strong>{what}</strong> works on one class period. Choose one:</p>
    <div className="row wrap">{classes.map(c => <Link key={c.id} className="btn primary" prefetch={false} href={href(c.id)}>{periodLabel(c)}</Link>)}</div>
  </section>
}

/** Collapsed help: explanations stay available without pushing the working controls down. */
export function Help({ children, label = 'How this works' }: { children: React.ReactNode; label?: string }) {
  return <details className="ws-help"><summary>{label}</summary><div className="small muted stack">{children}</div></details>
}

export const withC = (path: string, c?: string) => !c ? path : path + (path.includes('?') ? '&' : '?') + 'c=' + c
