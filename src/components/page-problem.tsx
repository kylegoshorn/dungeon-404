'use client'
// Shown when a page cannot be drawn, for example when the database is briefly out of reach. Without it the framework shows
// its own page: near-black words on this site's near-black background. Says nothing about the cause, to anyone.
export function PageProblem({ staff = false }: { staff?: boolean }) {
  return <main id="main" className="stack" role="alert" style={{ maxWidth: 560, margin: '12vh auto', padding: '0 1.25rem', textAlign: 'center' }}>
    <h1>This page did not load</h1>
    <p>{staff ? 'Everything already saved is safe. Wait a moment, then try again. If it keeps happening, use paper Bell Work for this class.' : 'Work you already submitted is safe. Wait a moment, then try again. If it keeps happening, tell your teacher.'}</p>
    <p><button type="button" className="btn primary" style={{ minHeight: 48 }} onClick={() => location.reload()}>Try again</button></p>
  </main>
}
