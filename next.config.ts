import type { NextConfig } from 'next'
import withPWA from '@ducanh2912/next-pwa'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
// This value is baked into the CSP at build time. If the build environment has
// no NEXT_PUBLIC_SUPABASE_URL, fall back to the wildcard rather than emitting an
// empty origin and blocking every Supabase request at runtime.
const supabaseConnect = supabaseUrl || 'https://*.supabase.co'

const csp = [
  "default-src 'self'",
  // *.plaid.com covers cdn.plaid.com (the Link SDK, which the service worker
  // fetches as a `connect`), plus development/sandbox/production API hosts.
  `connect-src 'self' ${supabaseConnect} wss://*.supabase.co https://*.plaid.com`,
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.plaid.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.plaid.com",
  "font-src 'self'",
  "frame-src 'self' https://*.plaid.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {},
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy',   value: csp },
          { key: 'X-Frame-Options',           value: 'DENY' },
          { key: 'X-Content-Type-Options',    value: 'nosniff' },
          { key: 'Referrer-Policy',           value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy',        value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

const withPWAConfig = withPWA({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  cacheOnFrontEndNav: true,
  workboxOptions: {
    runtimeCaching: [
      {
        // Plaid's Link SDK must never come from the service-worker cache: a
        // stale SDK breaks the connection flow, and intercepting it hides
        // CSP/CORS failures behind a confusing "no-response" error.
        urlPattern: /^https:\/\/cdn\.plaid\.com\/.*/i,
        handler: 'NetworkOnly',
      },
    ],
  },
})

export default withPWAConfig(nextConfig)
