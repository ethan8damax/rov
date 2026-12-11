'use client'

import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '@/components/ui/Card'
import {
  getBudgetCategoriesRange,
  getEarliestMonth,
  getIncomeSourcesRange,
} from '@/lib/queries/finance'
import { currentMonth } from '@/lib/utils'
import {
  monthLabel,
  monthRange,
  summarizeMonths,
  totalOf,
  yearlyTotals,
  type MonthTotals,
} from '@/lib/reports'

type Preset = '12m' | 'ytd' | '3y' | '5y' | 'all'

const PRESETS: { id: Preset; label: string }[] = [
  { id: '12m', label: 'Last 12 months' },
  { id: 'ytd', label: 'This year' },
  { id: '3y',  label: 'Last 3 years' },
  { id: '5y',  label: 'Last 5 years' },
  { id: 'all', label: 'All time' },
]

function shiftBack(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number)
  const index = year * 12 + (mon - 1) - delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

function rangeFor(preset: Preset, earliest: string | null): { from: string; to: string } {
  const now  = currentMonth()
  const year = Number(now.slice(0, 4))
  switch (preset) {
    case 'ytd': return { from: `${year}-01`, to: now }
    case '3y':  return { from: `${year - 2}-01`, to: now }
    case '5y':  return { from: `${year - 4}-01`, to: now }
    case 'all': return { from: earliest ?? now, to: now }
    default:    return { from: shiftBack(now, 11), to: now }
  }
}

function money(n: number, cents = false): string {
  const sign = n < 0 ? '-' : ''
  return `${sign}$${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  })}`
}

function rate(value: number | null): string {
  return value === null ? '—' : `${(value * 100).toFixed(0)}%`
}

export default function ReportsPage() {
  const [preset,   setPreset]   = useState<Preset>('12m')
  const [earliest, setEarliest] = useState<string | null>(null)
  const [rows,     setRows]     = useState<MonthTotals[]>([])
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState<string | null>(null)

  useEffect(() => {
    getEarliestMonth().then(setEarliest).catch(() => setEarliest(currentMonth()))
  }, [])

  const { from, to } = rangeFor(preset, earliest)

  useEffect(() => {
    if (preset === 'all' && !earliest) return
    let cancelled = false
    setLoading(true)
    setError(null)

    Promise.all([getIncomeSourcesRange(from, to), getBudgetCategoriesRange(from, to)])
      .then(([income, expenses]) => {
        if (cancelled) return
        setRows(summarizeMonths(monthRange(from, to), income, expenses))
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your history. Try again in a moment.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [from, to, preset, earliest])

  const total  = useMemo(() => totalOf(rows), [rows])
  const years  = useMemo(() => yearlyTotals(rows), [rows])
  const filled = useMemo(() => rows.filter(r => r.income > 0 || r.expenses > 0).length, [rows])

  const chartData = useMemo(() => rows.map(r => ({
    label:    monthLabel(r.month),
    income:   r.income,
    expenses: r.expenses,
  })), [rows])

  // Keep the axis readable when the range spans years.
  const tickInterval = Math.max(0, Math.ceil(chartData.length / 8) - 1)

  const exportHref = `/api/reports/income-expenses?from=${from}&to=${to}`

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-[20px] font-medium" style={{ color: 'var(--color-foreground)' }}>
          Income vs expenses
        </h1>
        <a
          href={exportHref}
          className="inline-flex items-center justify-center rounded-lg h-7 px-3 text-[12px]"
          style={{ color: 'var(--color-primary)' }}
          download
        >
          Download CSV
        </a>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-5">
        {PRESETS.map(p => {
          const active = p.id === preset
          return (
            <button
              key={p.id}
              onClick={() => setPreset(p.id)}
              className="rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors"
              style={{
                background: active ? 'var(--color-primary-subtle)' : 'var(--color-surface)',
                color:      active ? 'var(--color-primary)' : 'var(--color-muted)',
                border:     '0.5px solid var(--color-border)',
              }}
            >
              {p.label}
            </button>
          )
        })}
      </div>

      {error && (
        <p className="text-[13px] mb-4" style={{ color: 'var(--color-negative)' }}>{error}</p>
      )}

      <div className="grid grid-cols-2 gap-2 mb-5">
        <Card>
          <p className="text-[11px] font-medium mb-1" style={{ color: 'var(--color-muted)' }}>Income</p>
          <p className="text-[20px] font-medium" style={{ color: 'var(--color-positive)' }}>
            {money(total.income)}
          </p>
        </Card>
        <Card>
          <p className="text-[11px] font-medium mb-1" style={{ color: 'var(--color-muted)' }}>Expenses</p>
          <p className="text-[20px] font-medium" style={{ color: 'var(--color-negative)' }}>
            {money(total.expenses)}
          </p>
        </Card>
        <Card>
          <p className="text-[11px] font-medium mb-1" style={{ color: 'var(--color-muted)' }}>Net</p>
          <p
            className="text-[20px] font-medium"
            style={{ color: total.net < 0 ? 'var(--color-negative)' : 'var(--color-foreground)' }}
          >
            {money(total.net)}
          </p>
        </Card>
        <Card>
          <p className="text-[11px] font-medium mb-1" style={{ color: 'var(--color-muted)' }}>Saved</p>
          <p className="text-[20px] font-medium" style={{ color: 'var(--color-foreground)' }}>
            {rate(total.savingsRate)}
          </p>
        </Card>
      </div>

      {!loading && filled === 0 ? (
        <Card className="mb-5">
          <p className="text-[13px] mb-2" style={{ color: 'var(--color-foreground)' }}>
            No income or spending recorded in this range yet.
          </p>
          <p className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
            Rov reports the months you have filled in on the Budget page — it does not invent
            history. Record past months there and they show up here.
          </p>
        </Card>
      ) : (
        <>
          <Card className="mb-5">
            <p className="text-[11px] font-medium mb-3" style={{ color: 'var(--color-muted)' }}>
              Monthly
            </p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} margin={{ top: 4, right: 0, bottom: 0, left: -18 }}>
                <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  interval={tickInterval}
                  tick={{ fontSize: 10, fill: 'var(--color-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: 'var(--color-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `$${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  cursor={false}
                  contentStyle={{
                    background:   'var(--color-surface)',
                    border:       '0.5px solid var(--color-border)',
                    borderRadius: '8px',
                    fontSize:     '12px',
                    color:        'var(--color-foreground)',
                  }}
                  formatter={(value, name) => [money(Number(value ?? 0)), name === 'income' ? 'Income' : 'Expenses']}
                />
                <Bar dataKey="income"   fill="var(--color-positive)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expenses" fill="var(--color-negative)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          <Card>
            <p className="text-[11px] font-medium mb-3" style={{ color: 'var(--color-muted)' }}>
              By year
            </p>
            <div className="flex flex-col">
              <div
                className="flex items-center justify-between py-1.5 text-[11px] font-medium border-b"
                style={{ color: 'var(--color-muted)', borderColor: 'var(--color-border)' }}
              >
                <span className="w-12">Year</span>
                <span className="w-20 text-right">Income</span>
                <span className="w-20 text-right">Expenses</span>
                <span className="w-20 text-right">Net</span>
                <span className="w-12 text-right">Saved</span>
              </div>
              {years.map(y => (
                <div
                  key={y.year}
                  className="flex items-center justify-between py-2 text-[13px] border-b"
                  style={{ color: 'var(--color-foreground)', borderColor: 'var(--color-border)' }}
                >
                  <span className="w-12">{y.year}</span>
                  <span className="w-20 text-right">{money(y.income)}</span>
                  <span className="w-20 text-right">{money(y.expenses)}</span>
                  <span
                    className="w-20 text-right"
                    style={{ color: y.net < 0 ? 'var(--color-negative)' : 'var(--color-foreground)' }}
                  >
                    {money(y.net)}
                  </span>
                  <span className="w-12 text-right">{rate(y.savingsRate)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between py-2 text-[13px] font-medium">
                <span className="w-12">Total</span>
                <span className="w-20 text-right">{money(total.income)}</span>
                <span className="w-20 text-right">{money(total.expenses)}</span>
                <span
                  className="w-20 text-right"
                  style={{ color: total.net < 0 ? 'var(--color-negative)' : 'var(--color-foreground)' }}
                >
                  {money(total.net)}
                </span>
                <span className="w-12 text-right">{rate(total.savingsRate)}</span>
              </div>
            </div>
          </Card>
        </>
      )}

      <p className="text-[11px] mt-4" style={{ color: 'var(--color-muted)' }}>
        {loading
          ? 'Loading…'
          : `${filled} of ${rows.length} month${rows.length !== 1 ? 's' : ''} have recorded income or spending.`}
        {' '}Income and expenses come from the amounts you confirm on the Budget page.
      </p>
    </div>
  )
}
