'use client'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { logout } from '@/app/actions/auth'
import * as hall from '@/lib/client/hall'
import { Corp } from '@/components/art'
import { Toast, Button } from '@/components/ui/core'
import { Modal } from '@/components/ui/dialog'
import { Icon } from './icon'
import { studentGroups, teacherGroups, teacherToolbar } from './groups'

type Classroom = { id: string; name: string }
export function WorkspaceShell({
  teacher = false,
  admin = false,
  classes = [],
  initialClass = '',
  identity,
  controls,
  children,
}: {
  teacher?: boolean
  admin?: boolean
  classes?: Classroom[]
  initialClass?: string
  identity: string
  controls: ReactNode
  children: ReactNode
}) {
  const path = usePathname(),
    params = useSearchParams(),
    router = useRouter()
  const groups = teacher ? teacherGroups : studentGroups
  const home = teacher ? '/teacher' : '/crawler'
  const [saved, setSaved] = useState(initialClass)
  const selected = classes.find((c) => c.id === params.get('c'))?.id || saved
  const [hash, setHash] = useState(''),
    [drawer, setDrawer] = useState(false),
    [open, setOpen] = useState(''),
    [notice, setNotice] = useState('')
  useEffect(() => {
    const sync = () => setHash(location.hash)
    sync()
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [path, params])
  useEffect(() => {
    if (selected) {
      document.cookie =
        'd404_class=' + encodeURIComponent(selected) + '; Path=/; SameSite=Lax'
      setSaved(selected)
    }
  }, [selected])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(''), 2400)
      return () => clearTimeout(t)
    }
  }, [notice])
  const parsed = (href: string) => new URL(href, 'https://dungeon.invalid')
  const scoped = (href: string) => {
    const url = parsed(href)
    if (teacher && selected) url.searchParams.set('c', selected)
    return url.pathname + url.search + url.hash
  }
  const matches = (href?: string) => {
    if (!href || href === 'logout') return -1
    const url = parsed(href)
    if (
      path !== url.pathname &&
      (url.pathname === home || !path.startsWith(url.pathname + '/'))
    )
      return -1
    if (url.hash && url.hash !== hash) return -1
    for (const [key, value] of url.searchParams)
      if (params.get(key) !== value) return -1
    return url.pathname.length + url.search.length + url.hash.length
  }
  const overview = (g: (typeof groups)[number]) =>
    g.hub && !g.items.some(([, href]) => href === g.hub) ? g.hub : undefined
  const current = groups
    .flatMap((g) => [
      ...g.items.map(([label, href]) => ({
        label,
        href,
        group: g.name,
        score: matches(href),
      })),
      ...(overview(g)
        ? [{ label: 'Overview', href: g.hub, group: g.name, score: matches(g.hub) }]
        : []),
    ])
    .filter((i) => i.score >= 0)
    .sort((a, b) => b.score - a.score)[0]
  // Collapsible sidebar (desktop); the preference stays on this device only.
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    if (teacher) setCollapsed(localStorage.getItem('d404.sidebar') === 'collapsed')
  }, [teacher])
  const toggleRail = () => {
    const next = !collapsed
    setCollapsed(next)
    try { localStorage.setItem('d404.sidebar', next ? 'collapsed' : 'open') } catch {}
  }
  const toolActive = (href: string) => path === href || path.startsWith(href + '/')
  // Progressive disclosure: only the workspace you are in starts expanded.
  useEffect(() => {
    if (current?.group) setOpen(current.group)
  }, [current?.group])
  const choose = (id: string) => {
    document.cookie =
      'd404_class=' + encodeURIComponent(id) + '; Path=/; SameSite=Lax'
    setSaved(id)
    setNotice(classes.find((c) => c.id === id)?.name ?? '')
    // Keep the workspace tab (and other view settings) when switching class period.
    const query = new URLSearchParams(params.toString())
    query.set('c', id)
    for (const k of ['day', 'student', 'p']) query.delete(k)
    router.push(
      (path.startsWith('/teacher/student/') ? home : path) + '?' + query,
    )
  }
  const menu = (mobile: boolean) => (
    <nav aria-label={teacher ? 'Teacher navigation' : 'Crawler navigation'}>
      {groups.map((group) => {
        const expanded = open === group.name,
          id = (mobile ? 'mobile-' : 'rail-') + group.icon
        return (
          <div
            className="nav-group"
            key={group.name}
            onKeyDown={(e) => {
              if (expanded && e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setOpen('')
                e.currentTarget.querySelector('button')?.focus()
              }
            }}
          >
            <button
              className={'group-trigger' + (group.secondary ? ' secondary' : '')}
              data-active={
                current?.group === group.name ||
                (path === '/teacher/admin' && group.secondary) ||
                (path.startsWith('/teacher/student/') &&
                  group.name === 'My Classes') ||
                undefined
              }
              aria-expanded={expanded}
              aria-controls={id}
              onClick={() => setOpen(expanded ? '' : group.name)}
            >
              <Icon name={group.icon} />
              {group.name}
              <Icon name="down" />
            </button>
            <div className="group-items" hidden={!expanded} id={id}>
              {overview(group) && (
                <Link
                  href={scoped(group.hub!)}
                  prefetch={false}
                  aria-current={current?.href === group.hub ? 'page' : undefined}
                  onClick={() => setDrawer(false)}
                >
                  Overview
                </Link>
              )}
              {group.items.map(([label, href]) =>
                href === 'logout' ? (
                  <form key={label} action={logout} onSubmit={() => hall.signOut()}>
                    <button className="nav-action">{label}</button>
                  </form>
                ) : href ? (
                  <Link
                    key={label}
                    href={scoped(href)}
                    prefetch={false}
                    aria-current={current?.href === href ? 'page' : undefined}
                    onClick={() => {
                      setDrawer(false)
                      setHash(parsed(href).hash)
                    }}
                  >
                    {label}
                  </Link>
                ) : (
                  <span key={label}>
                    {label}
                    <small>Planned</small>
                  </span>
                ),
              )}
              {admin && group.secondary && (
                <Link
                  href={scoped('/teacher/admin')}
                  aria-current={path === '/teacher/admin' ? 'page' : undefined}
                >
                  Demo Controls
                </Link>
              )}
            </div>
          </div>
        )
      })}
    </nav>
  )
  return (
    <div className={'workspace ' + (teacher ? 'staff' : 'player') + (collapsed ? ' rail-collapsed' : '')}>
      <aside className="workspace-rail">
        <Link className="brand" href={scoped(home)}>
          <Corp /> Dungeon <b>404</b>
        </Link>
        {!teacher && <div className="player-art" aria-hidden="true" />}
        {menu(false)}
      </aside>
      <div className="workspace-body">
        <header className="workspace-bar">
          <Button
            className="drawer-trigger"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" /> Menu
          </Button>
          {teacher && (
            <button
              type="button"
              className="rail-toggle btn sm ghost"
              aria-pressed={collapsed}
              aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
              title={collapsed ? 'Show sidebar' : 'Hide sidebar'}
              onClick={toggleRail}
            >
              <Icon name="sidebar" />
            </button>
          )}
          {teacher && (
            <Link className="bar-brand" href={scoped(home)} aria-label="Dungeon 404 · Today’s Classroom">
              <Corp /> <b>404</b>
            </Link>
          )}
          {teacher ? (
            <nav className="daily-tools" aria-label="Daily tools">
              {teacherToolbar.map(([label, href, icon, classScoped]) => (
                <Link
                  key={href}
                  href={classScoped ? scoped(href) : href}
                  prefetch={false}
                  aria-current={toolActive(href) ? 'page' : undefined}
                  onClick={() => setDrawer(false)}
                >
                  <Icon name={icon} />
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
          ) : (
            <div className="workspace-name">
              Crawler interface
              <small>{identity}</small>
            </div>
          )}
          {teacher && classes.length > 0 && (
            <label className="class-choice">
              <span>Classroom</span>
              <select
                aria-label="Classroom"
                value={selected}
                onChange={(e) => choose(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="shell-controls">
            {teacher && <small className="shell-identity">{identity}</small>}
            {controls}
          </div>
        </header>
        <main id="main" className="main">
          <nav aria-label="Breadcrumb" className="crumb">
            <Link href={scoped(home)}>{teacher ? 'Teacher' : 'Crawler'}</Link> /{' '}
            {current?.group ??
              (path.startsWith('/teacher/student/')
                ? 'My Classes'
                : 'Settings & Administration')}
            {(!current || current.label !== current.group) && (
              <>
                {' '}/{' '}
                {path.startsWith('/teacher/student/')
                  ? 'Student details'
                  : (current?.label ?? 'Demo Controls')}
              </>
            )}
          </nav>
          {children}
        </main>
      </div>
      <Modal
        open={drawer}
        onClose={() => setDrawer(false)}
        title={teacher ? 'Teacher console' : 'Crawler interface'}
      >
        {menu(true)}
      </Modal>
      <Toast message={notice && 'Classroom · ' + notice} />
    </div>
  )
}
