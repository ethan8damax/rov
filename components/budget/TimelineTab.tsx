'use client'

import { useMemo } from 'react'
import Card from '@/components/ui/Card'
import { currentMonth, fmtWhole } from '@/lib/utils'
import {
  buildSchedule,
  countUndated,
  lowestPoint,
  ordinal,
  scheduleTotals,
  withRunningBalance,
} from '@/lib/schedule'
import type { BudgetCategory, IncomeSource, RecurringPayment } from '@/types'

function signed(n: number): string {
  return `${n < 0 ? '−' : ''}${fmtWhole(n)}`
}

export default function TimelineTab({
  month,
  incomes,
  categories,
  recurrings,
}: {
  month: string
  incomes: IncomeSource[]
  categories: BudgetCategory[]
  recurrings: RecurringPayment[]
}) {
  const { entries, undated, totals, rows, low } = useMemo(() => {
    // Fixed bills are budget_categories rows linked to a recurring payment; the
    // day lives on the recurring payment, the amount for this month lives on the
    // category. Use both so an edited bill shows its current amount.
    const bills = categories
      .filter(c => c.recurring_payment_id)
      .map(c => ({
        id:       c.id,
        name:     c.name,
        expected: c.expected,
        due_day:  recurrings.find(r => r.id === c.recurring_payment_id)?.due_day ?? null,
      }))

    const input = {
      month,
      incomes: incomes.map(i => ({
        id: i.id, name: i.name, owner: i.owner, expected: i.expected, pay_day: i.pay_day,
      })),
      bills,
    }

    const entries = buildSchedule(input)
    const rows    = withRunningBalance(entries)

    return {
      entries,
      rows,
      undated: countUndated(input),
      totals:  scheduleTotals(entries),
      low:     lowestPoint(rows),
    }
  }, [month, incomes, categories, recurrings])

  const isCurrentMonth = month === currentMonth()
  const today          = new Date().getDate()
  const undatedTotal   = undated.income + undated.expenses

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[13px] font-medium" style={{ color: 'var(--color-foreground)' }}>
            When money moves
          </span>
          <span className="text-[12px] tabular-nums" style={{ color: 'var(--color-foreground-secondary)' }}>
            {signed(totals.net)} net
          </span>
        </div>
        <p className="text-[12px] mb-4" style={{ color: 'var(--color-muted)' }}>
          Set a day on income sources and bills to see the month in the order it happens.
        </p>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <p className="text-[11px] mb-0.5" style={{ color: 'var(--color-muted)' }}>In</p>
            <p className="text-[15px] font-medium tabular-nums" style={{ color: 'var(--color-positive)' }}>
              {fmtWhole(totals.income)}
            </p>
          </div>
          <div>
            <p className="text-[11px] mb-0.5" style={{ color: 'var(--color-muted)' }}>Out</p>
            <p className="text-[15px] font-medium tabular-nums" style={{ color: 'var(--color-negative)' }}>
              {fmtWhole(totals.expenses)}
            </p>
          </div>
          <div>
            <p className="text-[11px] mb-0.5" style={{ color: 'var(--color-muted)' }}>Lowest</p>
            <p
              className="text-[15px] font-medium tabular-nums"
              style={{ color: low < 0 ? 'var(--color-negative)' : 'var(--color-foreground)' }}
            >
              {signed(low)}
            </p>
          </div>
        </div>

        {low < 0 && (
          <p className="text-[12px] mt-3" style={{ color: 'var(--color-negative)' }}>
            Your balance dips below zero before the next money comes in.
          </p>
        )}
      </Card>

      <Card>
        {entries.length === 0 ? (
          <div className="py-6">
            <p className="text-[13px] mb-2" style={{ color: 'var(--color-foreground)' }}>
              Nothing has a day set for this month.
            </p>
            <p className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
              Add a day to an income source on the Income tab, or to a bill on the Recurring tab,
              and it appears here in date order.
            </p>
          </div>
        ) : (
          <>
            <div
              className="flex items-center gap-3 pb-2 mb-1 text-[11px]"
              style={{ color: 'var(--color-muted)', borderBottom: '0.5px solid var(--color-border)' }}
            >
              <span className="w-9">Day</span>
              <span className="flex-1">Item</span>
              <span className="w-[76px] text-right">Amount</span>
              <span className="w-[76px] text-right">Balance</span>
            </div>

            {rows.map(({ entry, balance }, index) => {
              const isToday = isCurrentMonth && entry.day === today
              const showTodayMarker = isCurrentMonth && entry.day > today && (index === 0 || rows[index - 1].entry.day <= today)

              return (
                <div key={`${entry.kind}-${entry.id}`}>
                  {showTodayMarker && (
                    <p
                      className="text-[10px] py-1.5"
                      style={{ color: 'var(--color-primary)', borderTop: '0.5px dashed var(--color-border)' }}
                    >
                      Today is the {ordinal(today)}
                    </p>
                  )}
                  <div
                    className="flex items-center gap-3 py-2"
                    style={{
                      borderBottom: '0.5px solid var(--color-border)',
                      background: isToday ? 'var(--color-primary-subtle)' : 'transparent',
                    }}
                  >
                    <span className="w-9 text-[12px] tabular-nums" style={{ color: 'var(--color-muted)' }}>
                      {ordinal(entry.day)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="text-[13px]" style={{ color: 'var(--color-foreground)' }}>
                        {entry.name}
                      </span>
                      {entry.detail && (
                        <span className="ml-2 text-[11px]" style={{ color: 'var(--color-muted)' }}>
                          {entry.detail}
                        </span>
                      )}
                    </span>
                    <span
                      className="w-[76px] text-right text-[13px] tabular-nums"
                      style={{ color: entry.kind === 'income' ? 'var(--color-positive)' : 'var(--color-foreground)' }}
                    >
                      {entry.kind === 'income' ? `+${fmtWhole(entry.amount)}` : `−${fmtWhole(entry.amount)}`}
                    </span>
                    <span
                      className="w-[76px] text-right text-[13px] tabular-nums"
                      style={{ color: balance < 0 ? 'var(--color-negative)' : 'var(--color-foreground-secondary)' }}
                    >
                      {signed(balance)}
                    </span>
                  </div>
                </div>
              )
            })}
          </>
        )}

        {undatedTotal > 0 && (
          <p className="text-[11px] mt-3" style={{ color: 'var(--color-muted)' }}>
            {undated.income > 0 && `${undated.income} income source${undated.income === 1 ? '' : 's'} `}
            {undated.income > 0 && undated.expenses > 0 && 'and '}
            {undated.expenses > 0 && `${undated.expenses} bill${undated.expenses === 1 ? '' : 's'} `}
            {undatedTotal === 1 ? 'has' : 'have'} no day set, so {undatedTotal === 1 ? 'it is' : 'they are'} not shown above.
          </p>
        )}
      </Card>
    </div>
  )
}
