import type { NextConfig } from 'next'

// Convergence H: Content Security Policy in REPORT-ONLY mode. Browsers log violations to the console but
// block nothing, so classroom pages cannot break. Promote to enforcing only after a clean review (SECURITY_AUDIT.md).
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "frame-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

// Sprint 17: every non-production Vercel build (previews and the permanent staging address,
// dungeon-404-staging.vercel.app) asks search engines not to index it. Production is unaffected.
const NOINDEX = process.env.VERCEL_ENV === 'preview' ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // RC security review: the app renders plain <img> tags and never uses next/image or next/og. Turning the optimizer
  // off removes the /_next/image endpoint (the code path behind several 2026 Next.js advisories) from the attack surface.
  images: { unoptimized: true },
  serverExternalPackages: ['@electric-sql/pglite', 'fontkit'],
  // Hosted deployments require DATABASE_URL; embedded PGlite is for local development only.
  // Do not package its WASM database in every serverless function.
  ...(process.env.VERCEL ? { outputFileTracingExcludes: { '/**': ['./node_modules/@electric-sql/pglite/**/*'] } } : {}),
  outputFileTracingIncludes: {
    '/**': ['./db/migrations/*.sql', './db/curriculum/*.json'],
    // Report PDFs embed these fonts (read at request time, so tracing cannot see them).
    '/teacher/reports/download': ['./assets/fonts/*.ttf'],
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Content-Security-Policy-Report-Only', value: CSP_REPORT_ONLY },
        ...NOINDEX,
      ],
    }]
  },
}

export default nextConfig
