import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Resolve the signed-in user's household, server-side.
 *
 * Uses `.limit(1)` rather than `.maybeSingle()` on purpose. A user who signed up
 * on their own and later accepted a household invite can end up with more than
 * one `household_members` row; `maybeSingle()` turns that into an error with null
 * data, and every caller then treats it as "no household" — which reads to the
 * user as a silently empty app (no banks, no budget).
 *
 * Returns null when the user has no membership at all, so callers can say so
 * instead of rendering zeros.
 */
export async function getHouseholdIdForUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', userId)
    .limit(1)
  if (error) throw error
  return data?.[0]?.household_id ?? null
}

/**
 * Pull Plaid's own error code/message out of an SDK error so the UI can show
 * something actionable instead of "Something went wrong".
 */
export function plaidErrorDetails(err: unknown): {
  error: string
  error_code: string | null
  error_type: string | null
} {
  const data = (err as {
    response?: { data?: { error_message?: string; error_code?: string; error_type?: string } }
  })?.response?.data
  return {
    error:      data?.error_message ?? 'Bank connection failed',
    error_code: data?.error_code    ?? null,
    error_type: data?.error_type    ?? null,
  }
}

/** Plaid error codes that mean "the user has to sign in to the bank again". */
export const REAUTH_ERROR_CODES = new Set([
  'ITEM_LOGIN_REQUIRED',
  'PENDING_EXPIRATION',
  'INVALID_CREDENTIALS',
  'INVALID_MFA',
  'ITEM_LOCKED',
])
