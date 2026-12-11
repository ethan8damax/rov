import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { plaidClient } from '@/lib/plaid/client'
import { getHouseholdIdForUser, plaidErrorDetails, REAUTH_ERROR_CODES } from '@/lib/supabase/household'
import type { AccountWithBalance, PlaidItemError } from '@/types'

export async function GET() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const householdId = await getHouseholdIdForUser(supabase, user.id)
  if (!householdId) return NextResponse.json({ accounts: [], errors: [] })

  const { data: items } = await supabase
    .from('plaid_items')
    .select('id, access_token, institution_name')
    .eq('household_id', householdId)
  if (!items || items.length === 0) return NextResponse.json({ accounts: [], errors: [] })

  // Load any custom names the user has saved — prefer these over Plaid's names
  const { data: localAccounts } = await supabase
    .from('plaid_accounts')
    .select('account_id, name')
    .eq('household_id', householdId)
  const nameOverrides = new Map((localAccounts ?? []).map(a => [a.account_id, a.name]))

  const allAccounts: AccountWithBalance[] = []
  const errors: PlaidItemError[] = []
  for (const item of items) {
    try {
      const res = await plaidClient.accountsBalanceGet({ access_token: item.access_token })
      for (const acct of res.data.accounts) {
        allAccounts.push({
          item_id:          item.id,
          account_id:       acct.account_id,
          name:             nameOverrides.get(acct.account_id) ?? acct.name,
          type:             acct.type,
          subtype:          acct.subtype ?? '',
          mask:             acct.mask ?? '',
          institution_name: item.institution_name,
          balances: {
            current:           acct.balances.current        ?? null,
            available:         acct.balances.available      ?? null,
            iso_currency_code: acct.balances.iso_currency_code ?? null,
          },
        })
      }
    } catch (err) {
      // Don't swallow this. A broken item used to look identical to "no bank
      // connected", so a bank needing re-authentication showed up as an empty
      // account list with no explanation.
      const details = plaidErrorDetails(err)
      console.error('[accounts] failed to fetch item', item.id, details.error_code, details.error)
      errors.push({
        item_id:          item.id,
        institution_name: item.institution_name,
        error:            details.error,
        error_code:       details.error_code,
        needs_reauth:     details.error_code ? REAUTH_ERROR_CODES.has(details.error_code) : false,
      })
    }
  }

  return NextResponse.json({ accounts: allAccounts, errors })
}
