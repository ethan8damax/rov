import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getHouseholdIdForUser } from '@/lib/supabase/household'
import { monthRange, summarizeMonths, toCsv } from '@/lib/reports'

/**
 * CSV export of income vs expenses, one row per month plus a total.
 * GET /api/reports/income-expenses?from=YYYY-MM&to=YYYY-MM
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new NextResponse('Unauthorized', { status: 401 })

  const householdId = await getHouseholdIdForUser(supabase, user.id)
  if (!householdId) return new NextResponse('No household found', { status: 400 })

  const from = request.nextUrl.searchParams.get('from') ?? ''
  const to   = request.nextUrl.searchParams.get('to') ?? ''
  const months = monthRange(from, to)
  if (months.length === 0) {
    return new NextResponse('Invalid range — expected from=YYYY-MM&to=YYYY-MM', { status: 400 })
  }

  const [{ data: income, error: incomeErr }, { data: expenses, error: expenseErr }] = await Promise.all([
    supabase.from('income_sources')
      .select('month, actual')
      .eq('household_id', householdId)
      .gte('month', from)
      .lte('month', to)
      .limit(5000),
    supabase.from('budget_categories')
      .select('month, actual')
      .eq('household_id', householdId)
      .gte('month', from)
      .lte('month', to)
      .limit(5000),
  ])

  if (incomeErr || expenseErr) {
    console.error('[reports/income-expenses]', incomeErr ?? expenseErr)
    return new NextResponse('Could not build the report', { status: 500 })
  }

  const csv = toCsv(summarizeMonths(months, income ?? [], expenses ?? []))

  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      'Content-Type':        'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="rov-income-vs-expenses-${from}-to-${to}.csv"`,
      'Cache-Control':       'no-store',
    },
  })
}
