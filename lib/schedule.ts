/**
 * Day-level scheduling.
 *
 * Rov is month-granular by design, but a month tells you nothing about whether
 * you run out of money on the 12th before the paycheck lands on the 15th. These
 * helpers turn the month's income and fixed bills into a dated, ordered list
 * with a running balance.
 *
 * Pure functions only — no Supabase, no React.
 */

export type ScheduleKind = 'income' | 'expense'

export interface ScheduleEntry {
  id: string
  kind: ScheduleKind
  name: string
  /** Owner for income sources; unused for bills. */
  detail: string | null
  /** Always positive; `kind` carries the direction. */
  amount: number
  /** Clamped to the month's real length (31 becomes 28 in February). */
  day: number
  month: string
}

export interface ScheduledRow {
  entry: ScheduleEntry
  /** Balance after this entry, starting from `opening`. */
  balance: number
}

export interface ScheduleInput {
  month: string
  incomes: {
    id: string
    name: string
    owner?: string | null
    expected: number
    pay_day?: number | null
  }[]
  bills: {
    id: string
    name: string
    expected: number
    due_day?: number | null
  }[]
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

export function isMonth(value: string): boolean {
  return MONTH_RE.test(value)
}

/** Real number of days in a `YYYY-MM` month (leap years included). */
export function daysInMonth(month: string): number {
  const [year, mon] = month.split('-').map(Number)
  if (!year || !mon) return 31
  return new Date(year, mon, 0).getDate()
}

/** A bill set to the 31st still has to land in February. */
export function clampDay(day: number, month: string): number {
  const last = daysInMonth(month)
  if (!Number.isFinite(day)) return last
  return Math.min(Math.max(Math.round(day), 1), last)
}

function isValidDay(day: number | null | undefined): day is number {
  return typeof day === 'number' && Number.isFinite(day) && day >= 1 && day <= 31
}

/** Dated entries only, ordered by day then income-before-expense then name. */
export function buildSchedule({ month, incomes, bills }: ScheduleInput): ScheduleEntry[] {
  if (!isMonth(month)) return []

  const entries: ScheduleEntry[] = []

  for (const inc of incomes) {
    if (!isValidDay(inc.pay_day)) continue
    entries.push({
      id: inc.id,
      kind: 'income',
      name: inc.name,
      detail: inc.owner ?? null,
      amount: Math.abs(Number(inc.expected) || 0),
      day: clampDay(inc.pay_day, month),
      month,
    })
  }

  for (const bill of bills) {
    if (!isValidDay(bill.due_day)) continue
    entries.push({
      id: bill.id,
      kind: 'expense',
      name: bill.name,
      detail: null,
      amount: Math.abs(Number(bill.expected) || 0),
      day: clampDay(bill.due_day, month),
      month,
    })
  }

  return entries.sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day
    if (a.kind !== b.kind) return a.kind === 'income' ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

/** How many items have no day set — surfaced so they are never silently dropped. */
export function countUndated({ incomes, bills }: ScheduleInput): { income: number; expenses: number } {
  return {
    income:   incomes.filter(i => !isValidDay(i.pay_day)).length,
    expenses: bills.filter(b => !isValidDay(b.due_day)).length,
  }
}

export function withRunningBalance(entries: ScheduleEntry[], opening = 0): ScheduledRow[] {
  let balance = opening
  return entries.map(entry => {
    balance += entry.kind === 'income' ? entry.amount : -entry.amount
    return { entry, balance: Math.round(balance * 100) / 100 }
  })
}

export function scheduleTotals(entries: ScheduleEntry[]): {
  income: number
  expenses: number
  net: number
} {
  const income   = entries.filter(e => e.kind === 'income').reduce((s, e) => s + e.amount, 0)
  const expenses = entries.filter(e => e.kind === 'expense').reduce((s, e) => s + e.amount, 0)
  return {
    income:   Math.round(income * 100) / 100,
    expenses: Math.round(expenses * 100) / 100,
    net:      Math.round((income - expenses) * 100) / 100,
  }
}

/** Lowest running balance — the number that says whether you go short mid-month. */
export function lowestPoint(rows: ScheduledRow[], opening = 0): number {
  return rows.reduce((low, row) => Math.min(low, row.balance), opening)
}

/** "1st", "2nd", "3rd", "14th"… */
export function ordinal(day: number): string {
  const mod100 = day % 100
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`
  switch (day % 10) {
    case 1: return `${day}st`
    case 2: return `${day}nd`
    case 3: return `${day}rd`
    default: return `${day}th`
  }
}
