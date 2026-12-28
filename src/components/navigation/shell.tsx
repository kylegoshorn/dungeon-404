'use client'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { logout } from '@/app/actions/auth'
import { clearBellDrafts } from '@/lib/bell-work/draft'
import * as hall from '@/lib/client/hall'
import { Corp } from '@/components/art'
import { Toast, Button } from '@/components/ui/core'
import { Modal } from '@/components/ui/dialog'
import { Icon } from './icon'
import { SoundControl } from './sound-control'
import { studentGroups, teacherGroups, cockpitToolbar, studentPrimary } from './groups'
import { ProjectorRemote } from './projector-remote'
import { usePopover } from './popover'
import '@/components/attributes.css'

const initials = (name: string) => name.replace(/\(.*?\)/g, '').trim().split(/[\s.]+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '•'
import { resolveClass, resolveScope, scopeKind, periodLabel, gradeLabel, SCOPE_COOKIES, type Remembered, type ScopeClass } from '@/lib/scope'

type Classroom = ScopeClass
export function WorkspaceShell({
  teacher = false,
  projectorKey,
  admin = false,
  classes = [],
  initialSaved = {},
  currentClassId = null,
  identity,
  controls,
  badges = {},
  hide,
  children,
}: {
  teacher?: boolean
  projectorKey?: string
  admin?: boolean
  classes?: Classroom[]
  initialSaved?: Remembered
  currentClassId?:string|null
  identity: string
  controls: ReactNode
  /** Small counts on student destinations, keyed by address: { count, label } (for example unspent stat points). */
  badges?: Record<string, { count: number; label: string }>
  /** Student destinations whose switch is off. */
  hide?: string[]
  children: ReactNode
}) {
  const path = usePathname(),
    params = useSearchParams(),
    router = useRouter()
  const groups = teacher ? teacherGroups : hide?.length ? studentGroups.map(g => ({ ...g, items: g.items.filter(i => !hide.includes(i[1] ?? '')) })) : studentGroups
  const home = teacher ? '/teacher' : '/crawler'
  // Grade-first selection: one grade, then all of its class periods or one (lib/scope.ts; the server resolves the same way).
  const [saved, setSaved] = useState<Remembered>(initialSaved)
  const scope = teacher ? resolveScope(classes, { c: params.get('c'), grade: params.get('grade') }, saved) : null
  const kind = scopeKind(path, params)
  const oneClass = teacher ? resolveClass(classes, params.get('c'), saved) : null
  const selected = scope && !scope.all ? scope.cls?.id ?? '' : ''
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
  const remember = (next: Remembered) => {
    const set = (k: string, v?: string | null) => { if (v) document.cookie = k + '=' + encodeURIComponent(v) + '; Path=/; SameSite=Lax; Max-Age=31536000' }
    set(SCOPE_COOKIES.cls, next.cls); set(SCOPE_COOKIES.grade, next.grade); set(SCOPE_COOKIES.scope, next.scope)
    setSaved(s => ({ ...s, ...next }))
  }
  // A class or grade in the address (a link, a bookmark, another device) becomes this device's selection.
  const urlC = params.get('c'), urlGrade = params.get('grade')
  useEffect(() => {
    if (!teacher || !scope) return
    if (urlC && scope.cls?.id === urlC) remember({ cls: urlC, grade: scope.grade, scope: 'class' })
    else if (urlGrade && scope.grade === urlGrade) remember({ grade: urlGrade, scope: 'all' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teacher, urlC, urlGrade])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(''), 2400)
      return () => clearTimeout(t)
    }
  }, [notice])
  const parsed = (href: string) => new URL(href, 'https://dungeon.invalid')
  const scoped = (href: string) => {
    const url = parsed(href)
    if (teacher && scope && !['/teacher','/teacher/timer','/teacher/display','/teacher/curriculum/dashboard'].includes(url.pathname)) {
      if (url.pathname === '/teacher/bell-display' && url.searchParams.get('tab') === 'responses') { url.searchParams.delete('c'); url.searchParams.set('grade', scope.grade) }
      else if (!scope.all && scope.cls) url.searchParams.set('c', scope.cls.id)
      else url.searchParams.set('grade', scope.grade)
    }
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
    if (teacher) setCollapsed(localStorage.getItem('d404.sidebar') !== 'open')
  }, [teacher])
  const toggleRail = () => {
    const next = !collapsed
    setCollapsed(next)
    try { localStorage.setItem('d404.sidebar', next ? 'collapsed' : 'open') } catch {}
  }
  const toolActive = (href: string) => matches(href) >= 0
  const account = usePopover()
  // Progressive disclosure: only the workspace you are in starts expanded.
  useEffect(() => {
    if (current?.group) setOpen(current.group)
  }, [current?.group])
  // Keep the workspace tab (and other view settings) when the selection changes.
  const go = (set: Record<string, string>, drop: string[]) => {
    const query = new URLSearchParams(params.toString())
    for (const k of [...drop, 'day', 'student', 'p']) query.delete(k)
    for (const [k, v] of Object.entries(set)) query.set(k, v)
    router.push((path.startsWith('/teacher/student/') ? home : path) + '?' + query)
  }
  const chooseGrade = (grade: string) => {
    remember({ grade, scope: 'all' })
    setNotice(gradeLabel(grade) + ' · all class periods')
    go({ grade }, ['c'])
  }
  const choose = (id: string) => {
    if (id === 'all' && scope) return chooseGrade(scope.grade)
    const c = classes.find((x) => x.id === id)
    if (!c) return
    remember({ cls: id, grade: c.grade, scope: 'class' })
    setNotice(c.name)
    go({ c: id }, ['grade'])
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
                  <form key={label} action={logout} onSubmit={() => { hall.signOut(); try { clearBellDrafts(sessionStorage) } catch {} }}>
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
      {/* Students use the quick navigation and the Menu on every screen; a second full sidebar only repeated them. */}
      {teacher && <aside className="workspace-rail">
        <Link className="brand" href={scoped(home)}>
          <Corp /> Dungeon <b>404</b>
        </Link>
        {menu(false)}
      </aside>}
      <div className="workspace-body">
        <div className="workspace-top">
        {teacher ? (
        <header className="workspace-bar tb">
          {/* Top left: my teaching workspaces. Top right: what students see. Below: the full-width workspace. */}
          <div className="tb-left">
            <Button className="drawer-trigger" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
              <Icon name="menu" /> <span className="menu-word">Menu</span>
            </Button>
            <button type="button" className="rail-toggle tb-icon" aria-pressed={collapsed} aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'} title={collapsed ? 'Show sidebar' : 'Hide sidebar'} onClick={toggleRail}>
              <Icon name="sidebar" />
            </button>
            <Link className="bar-brand" href={scoped(home)} aria-label="Dungeon 404 · Today’s Classroom">
              <Corp /> <b>404</b>
            </Link>
            <nav className="daily-tools" aria-label="Daily tools">
              {cockpitToolbar.map(([label, href, icon, classScoped, short]) => (
                <Link key={href} href={classScoped ? scoped(href) : href} prefetch={false} aria-current={toolActive(href) ? 'page' : undefined} onClick={() => setDrawer(false)}>
                  <Icon name={icon} />
                  <span className="t-long">{label}</span>
                  <span className="t-short" aria-hidden="true">{short}</span>
                </Link>
              ))}
            </nav>
            {classes.length > 0 && !['/teacher/display','/teacher/timer','/teacher/broadcast','/teacher/teach-live'].includes(path) && <label className="cockpit-period">
              <span className="sr-only">Active class period</span>
              <select aria-label="Active class period" autoComplete="off" value={scope?.cls?.id ?? ''} onChange={e => choose(e.target.value)}>
                <option value="" disabled>Choose period</option>
                {classes.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} · {periodLabel(c)}</option>)}
              </select>
            </label>}
          </div>
          <div className="tb-right">
            {projectorKey && <ProjectorRemote storageKey={projectorKey} grades={[...new Set(classes.map(c => c.grade))]} classroomId={(['/teacher/cfu','/teacher/teach-live'].includes(path) ? params.get('c') : null) ?? scope?.cls?.id ?? currentClassId ?? null} />}
            {classes.length > 0 && <SoundControl classes={classes.map((c) => ({ id: c.id, label: `${gradeLabel(c.grade)} · ${periodLabel(c)}` }))} current={scope?.cls?.id ?? null} />}
            <div className="tb-account" ref={account.root}>
              <button type="button" className="tb-icon tb-avatar" aria-label="Account" aria-haspopup="dialog" aria-expanded={account.open} onClick={account.toggle} title={identity}>
                <span aria-hidden="true">{initials(identity)}</span>
              </button>
              <div className="pc-pop tb-account-pop" role="dialog" aria-label="Account" hidden={!account.open}>
                <p className="pc-pop-title">Signed in</p>
                <p className="tb-identity">{identity}</p>
                <div className="tb-account-actions">{controls}</div>
              </div>
            </div>
          </div>
        </header>
        ) : (
        <header className="workspace-bar">
          <Button
            className="drawer-trigger"
            aria-label="Menu"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" /> <span className="menu-word">Menu</span>
          </Button>
          <Link className="workspace-name player-brand" href="/crawler" aria-label={'Dungeon 404 · ' + identity}>
            <Corp />
            <span>Dungeon <b>404</b><small>{identity}</small></span>
          </Link>
          <div className="shell-controls">
            {controls}
          </div>
        </header>
        )}
        {!teacher && <nav className="student-primary" aria-label="Student quick navigation">
          {studentPrimary.map(([label, href]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}{badges[href]?.count ? <><span className="nav-badge" aria-hidden="true">{badges[href].count}</span><span className="sr-only"> ({badges[href].count} {badges[href].label})</span></> : null}</Link>)}
        </nav>}
        </div>
        <main id="main" className="main">
          <nav aria-label="Breadcrumb" className="crumb">
            <Link href={scoped(home)}>{teacher ? 'Teacher' : 'Dungeon 404'}</Link> /{' '}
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
          {/* The two calendars have their own grade choice. */}
          {teacher && scope && !path.startsWith('/teacher/east-time') && path !== '/teacher/calendar' && path !== '/teacher/curriculum/calendar' && path !== '/teacher/curriculum/dashboard' && path !== '/teacher' && path !== '/teacher/display' && path !== '/teacher/timer' && path !== '/teacher/broadcast' && path !== '/teacher/cfu' && path !== '/teacher/teach-live' && (
            <div className="scope-choice" role="group" aria-label={path === "/teacher/bell-display" && params.get("tab") === "responses" ? "Grade" : "Grade and class period"}>
              <select aria-label="Grade" autoComplete="off" value={scope.grade} onChange={(e) => chooseGrade(e.target.value)}>
                {scope.grades.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
              </select>
              {!(path === "/teacher/bell-display" && params.get("tab") === "responses") && <select
                aria-label="Class period" autoComplete="off"
                value={kind === 'grade' ? (scope.all ? 'all' : selected) : kind === 'choose' ? (scope.cls?.id ?? '') : (oneClass?.id ?? '')}
                onChange={(e) => choose(e.target.value)}
              >
                {kind === 'grade' && scope.gradeClasses.length > 1 && <option value="all">All {scope.grade} classes</option>}
                {kind === 'choose' && !scope.cls && <option value="" disabled>Choose a period</option>}
                {scope.gradeClasses.map((c) => <option key={c.id} value={c.id}>{periodLabel(c)}</option>)}
              </select>}
            </div>
          )}
          {children}
        </main>
      </div>
      <Modal
        open={drawer}
        onClose={() => setDrawer(false)}
        title={teacher ? 'Teacher console' : 'All pages'}
      >
        {menu(true)}
      </Modal>
      <Toast message={notice && 'Classroom · ' + notice} />
    </div>
  )
}
