'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { usePlaidLink } from 'react-plaid-link'
import { exchangePublicToken } from '@/lib/plaid/link'
import RovWordmark from '@/components/brand/RovWordmark'

// Plaid sends the browser back here after the bank's own login page (OAuth
// institutions: Chase, Discover, Navy Federal, Capital One…). Link has to be
// re-initialized on this exact URL, query string included, or the session is
// lost and the bank connection never completes.
function ResumeLink({
  token,
  receivedRedirectUri,
  onConnected,
  onExit,
}: {
  token: string
  receivedRedirectUri: string
  onConnected: () => void
  onExit: () => void
}) {
  const onSuccess = useCallback(async (
    publicToken: string,
    metadata: { institution: { institution_id: string; name: string } | null },
  ) => {
    if (!metadata.institution) { onExit(); return }
    try {
      await exchangePublicToken(publicToken, metadata.institution)
      onConnected()
    } catch {
      onExit()
    }
  }, [onConnected, onExit])

  const { open, ready } = usePlaidLink({ token, receivedRedirectUri, onSuccess, onExit })

  useEffect(() => {
    if (ready) open()
  }, [ready, open])

  return null
}

function OAuthReturn() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const oauthStateId = searchParams.get('oauth_state_id')

  const [linkToken,          setLinkToken]          = useState<string | null>(null)
  const [receivedRedirectUri, setReceivedRedirectUri] = useState<string | null>(null)
  const [error,              setError]              = useState<string | null>(null)

  useEffect(() => {
    setReceivedRedirectUri(window.location.href)
  }, [])

  useEffect(() => {
    if (!receivedRedirectUri) return
    let cancelled = false
    ;(async () => {
      try {
        const res  = await fetch('/api/plaid/link-token', { method: 'POST' })
        const data = await res.json()
        if (!res.ok || !data.link_token) {
          throw new Error(data.error ?? 'Could not resume the bank connection')
        }
        if (!cancelled) setLinkToken(data.link_token)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not resume the bank connection')
        }
      }
    })()
    return () => { cancelled = true }
  }, [receivedRedirectUri])

  const handleConnected = useCallback(() => {
    router.replace('/accounts')
    router.refresh()
  }, [router])

  const handleExit = useCallback(() => {
    setLinkToken(null)
    setError('Bank sign-in was cancelled. Try connecting again from Accounts.')
  }, [])

  return (
    <div className="w-full max-w-sm text-center">
      <RovWordmark />

      <h1 className="font-serif text-[24px] mb-2">Finishing up</h1>

      {!error && (
        <p className="text-[13px]" style={{ color: 'var(--color-muted)' }}>
          Returning from your bank…
        </p>
      )}

      {error && (
        <p className="text-[13px]" style={{ color: 'var(--color-negative)' }}>{error}</p>
      )}

      {!oauthStateId && !error && (
        <p className="text-[12px] mt-3" style={{ color: 'var(--color-muted)' }}>
          This page only works as the return point from a bank sign-in.
        </p>
      )}

      {linkToken && receivedRedirectUri && (
        <ResumeLink
          token={linkToken}
          receivedRedirectUri={receivedRedirectUri}
          onConnected={handleConnected}
          onExit={handleExit}
        />
      )}

      {error && (
        <a
          href="/accounts"
          className="inline-block mt-6 text-[13px] underline"
          style={{ color: 'var(--color-primary)' }}
        >
          Back to accounts
        </a>
      )}
    </div>
  )
}

export default function OAuthPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Suspense fallback={null}>
        <OAuthReturn />
      </Suspense>
    </div>
  )
}
