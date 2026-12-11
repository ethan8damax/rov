export interface PlaidInstitution {
  institution_id: string
  name: string
}

/**
 * Trade a Link public_token for a stored access token (server-side) and let the
 * caller show the real reason when it fails — Plaid's message is far more
 * useful than "something went wrong".
 */
export async function exchangePublicToken(
  publicToken: string,
  institution: PlaidInstitution,
): Promise<void> {
  const res = await fetch('/api/plaid/exchange', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ public_token: publicToken, institution }),
  })
  if (res.ok) return

  const data = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(data.error ?? 'Failed to connect bank')
}
