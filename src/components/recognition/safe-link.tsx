/** External project links: new tab, no opener, no referrer, no SEO credit. Host shown so nobody is surprised. */
export function SafeLink({ href, children }: { href: string; children: React.ReactNode }) {
  let host = ''
  try { host = new URL(href).hostname } catch { return null }
  return <a href={href} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">{children} <span className="dim">({host}) ↗</span></a>
}
