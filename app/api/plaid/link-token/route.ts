import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { plaidClient } from '@/lib/plaid/client'
import { getHouseholdIdForUser, plaidErrorDetails } from '@/lib/supabase/household'
import { CountryCode, Products, type LinkTokenCreateRequest } from 'plaid'

export const dynamic = 'force-dynamic'

interface LinkTokenBody {
  /** Our plaid_items.id — present when repairing an existing connection. */
  item_id?: string
}

/**
 * Create a Link token.
 *
 * `redirect_uri` is not optional in practice: OAuth institutions (Chase,
 * Discover, Navy Federal, Capital One…) refuse to open inside Link unless the
 * token carries a redirect URI that is registered in the Plaid dashboard. With
 * it missing, Link fails with "couldn't connect to your institution" before the
 * user ever reaches their bank's login page.
 *
 * Set PLAID_REDIRECT_URI to override the default of `<origin>/oauth`.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => ({}))) as LinkTokenBody

  const redirectUri = process.env.PLAID_REDIRECT_URI ?? `${request.nextUrl.origin}/oauth`

  const params: LinkTokenCreateRequest = {
    user:          { client_user_id: user.id },
    client_name:   'Rov',
    country_codes: [CountryCode.Us],
    language:      'en',
    redirect_uri:  redirectUri,
    products:      [Products.Transactions],
  }

  if (body.item_id) {
    // Update mode: repair an existing Item (expired login, new MFA) instead of
    // creating a second one. Plaid rejects `products` in update mode.
    const householdId = await getHouseholdIdForUser(supabase, user.id)
    if (!householdId) {
      return NextResponse.json({ error: 'No household found' }, { status: 400 })
    }

    const { data: item } = await supabase
      .from('plaid_items')
      .select('access_token')
      .eq('id', body.item_id)
      .eq('household_id', householdId)
      .maybeSingle()
    if (!item?.access_token) {
      return NextResponse.json({ error: 'Bank connection not found' }, { status: 404 })
    }

    params.access_token = item.access_token
  }

  try {
    const response = await plaidClient.linkTokenCreate(params)
    return NextResponse.json({
      link_token:   response.data.link_token,
      redirect_uri: redirectUri,
    })
  } catch (err) {
    console.error('[link-token]', err)
    return NextResponse.json(plaidErrorDetails(err), { status: 500 })
  }
}
