/**
 * Income vs expenses aggregation.
 *
 * Pure functions only — no Supabase, no React — so the report page, the CSV
 * export route and the tests all agree on the numbers.
 *
 * Source of truth is the same one the budget page uses: `income_sources.actual`
 * and `budget_categories.actual` (the amounts the household confirmed moved),
 * not raw bank transactions. A month with no rows is reported as zero rather
 * than omitted, so a gap in the data is visible instead of silently smoothing
 * the trend.
 */

export interface MonthAmount {
  month: string
  actual: number
}

export interface MonthTotals {
  month: string
  income: number
  expenses: number
  net: number
  /** net / income as a fraction (0.16 = 16%). null when income was zero. */
  savingsRate: number | null
}

export interface PeriodTotals {
  income: number
  expenses: number
  net: number
  savingsRate: number | null
}

export interface YearTotals extends PeriodTotals {
  year: string
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

/** Months are `YYYY-MM` everywhere in this app. */
export function isMonth(value: string): boolean {
  return MONTH_RE.test(value)
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Cap on how far back a single report may go (20 years). */
const MAX_MONTHS = 240

/** Inclusive list of `YYYY-MM` strings from `from` to `to`. */
export function monthRange(from: string, to: string): string[] {
  if (!isMonth(from) || !isMonth(to) || from > to) return []

  const months: string[] = []
  let [year, month] = from.split('-').map(Number)

  while (months.length < MAX_MONTHS) {
    const current = `${year}-${String(month).padStart(2, '0')}`
    months.push(current)
    if (current === to) break
    month += 1
    if (month === 13) { month = 1; year += 1 }
  }

  return months
}

export function savingsRate(income: number, expenses: number): number | null {
  if (income <= 0) return null
  return (income - expenses) / income
}

/** Sum rows into one entry per month, in the order given. */
export function summarizeMonths(
  months: string[],
  incomeRows: MonthAmount[],
  expenseRows: MonthAmount[],
): MonthTotals[] {
  const incomeByMonth = new Map<string, number>()
  const expenseByMonth = new Map<string, number>()

  for (const row of incomeRows) {
    incomeByMonth.set(row.month, (incomeByMonth.get(row.month) ?? 0) + Number(row.actual ?? 0))
  }
  for (const row of expenseRows) {
    expenseByMonth.set(row.month, (expenseByMonth.get(row.month) ?? 0) + Number(row.actual ?? 0))
  }

  return months.map(month => {
    const income   = round2(incomeByMonth.get(month) ?? 0)
    const expenses = round2(expenseByMonth.get(month) ?? 0)
    return {
      month,
      income,
      expenses,
      net: round2(income - expenses),
      savingsRate: savingsRate(income, expenses),
    }
  })
}

export function totalOf(rows: MonthTotals[]): PeriodTotals {
  const income   = round2(rows.reduce((sum, r) => sum + r.income, 0))
  const expenses = round2(rows.reduce((sum, r) => sum + r.expenses, 0))
  return {
    income,
    expenses,
    net: round2(income - expenses),
    savingsRate: savingsRate(income, expenses),
  }
}

/** Roll monthly rows up per calendar year, newest year last. */
export function yearlyTotals(rows: MonthTotals[]): YearTotals[] {
  const byYear = new Map<string, MonthTotals[]>()

  for (const row of rows) {
    const year = row.month.slice(0, 4)
    const bucket = byYear.get(year)
    if (bucket) bucket.push(row)
    else byYear.set(year, [row])
  }

  return [...byYear.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, yearRows]) => ({ year, ...totalOf(yearRows) }))
}

/** "2026-06" → "Jun '26" */
export function monthLabel(month: string): string {
  const [year, mon] = month.split('-').map(Number)
  const name = new Date(year, mon - 1, 1).toLocaleDateString('en-US', { month: 'short' })
  return `${name} '${String(year).slice(2)}`
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * CSV for a spreadsheet: one row per month plus a total row.
 * `Savings rate (%)` is a plain number so it sorts and charts without cleanup.
 */
export function toCsv(rows: MonthTotals[]): string {
  const lines: string[] = ['Month,Income,Expenses,Net,Savings rate (%)']

  for (const row of rows) {
    lines.push([
      row.month,
      row.income.toFixed(2),
      row.expenses.toFixed(2),
      row.net.toFixed(2),
      row.savingsRate === null ? '' : (row.savingsRate * 100).toFixed(1),
    ].map(csvCell).join(','))
  }

  const total = totalOf(rows)
  lines.push([
    'Total',
    total.income.toFixed(2),
    total.expenses.toFixed(2),
    total.net.toFixed(2),
    total.savingsRate === null ? '' : (total.savingsRate * 100).toFixed(1),
  ].map(csvCell).join(','))

  return lines.join('\n')
}
