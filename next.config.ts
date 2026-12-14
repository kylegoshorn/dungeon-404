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

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['@electric-sql/pglite', 'fontkit'],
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
      ],
    }]
  },
}

export default nextConfig
