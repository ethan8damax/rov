import {
  buildSchedule,
  clampDay,
  countUndated,
  daysInMonth,
  lowestPoint,
  ordinal,
  scheduleTotals,
  withRunningBalance,
  type ScheduleInput,
} from './schedule'

describe('daysInMonth', () => {
  it('handles 30 and 31 day months', () => {
    expect(daysInMonth('2026-01')).toBe(31)
    expect(daysInMonth('2026-04')).toBe(30)
  })

  it('handles February in common and leap years', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2024-02')).toBe(29)
  })
})

describe('clampDay', () => {
  it('pulls a 31st due date back to the last real day', () => {
    expect(clampDay(31, '2026-02')).toBe(28)
    expect(clampDay(31, '2024-02')).toBe(29)
    expect(clampDay(31, '2026-04')).toBe(30)
    expect(clampDay(31, '2026-01')).toBe(31)
  })

  it('keeps ordinary days untouched', () => {
    expect(clampDay(15, '2026-02')).toBe(15)
  })

  it('never goes below the 1st', () => {
    expect(clampDay(0, '2026-01')).toBe(1)
    expect(clampDay(-4, '2026-01')).toBe(1)
  })
})

const baseInput: ScheduleInput = {
  month: '2026-06',
  incomes: [
    { id: 'i1', name: 'Paycheck',  owner: 'Ethan', expected: 3000, pay_day: 15 },
    { id: 'i2', name: 'Rental',    owner: 'Ethan', expected: 1200, pay_day: 1 },
    { id: 'i3', name: 'No date',   owner: 'Ethan', expected: 500,  pay_day: null },
  ],
  bills: [
    { id: 'b1', name: 'Rent',      expected: 1800, due_day: 1 },
    { id: 'b2', name: 'Electric',  expected: 140,  due_day: 12 },
    { id: 'b3', name: 'Card',      expected: 300,  due_day: 28 },
    { id: 'b4', name: 'Undated',   expected: 60,   due_day: null },
  ],
}

describe('buildSchedule', () => {
  it('orders by day, income before expense on the same day', () => {
    const entries = buildSchedule(baseInput)
    expect(entries.map(e => `${e.day}:${e.kind}:${e.name}`)).toEqual([
      '1:income:Rental',
      '1:expense:Rent',
      '12:expense:Electric',
      '15:income:Paycheck',
      '28:expense:Card',
    ])
  })

  it('drops entries with no day set', () => {
    const names = buildSchedule(baseInput).map(e => e.name)
    expect(names).not.toContain('No date')
    expect(names).not.toContain('Undated')
  })

  it('clamps a 31st bill into a short month', () => {
    const entries = buildSchedule({
      month: '2026-02',
      incomes: [],
      bills: [{ id: 'b', name: 'Card', expected: 100, due_day: 31 }],
    })
    expect(entries[0].day).toBe(28)
  })

  it('ignores out-of-range days instead of guessing', () => {
    const entries = buildSchedule({
      month: '2026-06',
      incomes: [{ id: 'i', name: 'Bad', expected: 10, pay_day: 45 }],
      bills: [{ id: 'b', name: 'Bad', expected: 10, due_day: 0 }],
    })
    expect(entries).toHaveLength(0)
  })

  it('returns nothing for a malformed month', () => {
    expect(buildSchedule({ ...baseInput, month: 'June' })).toEqual([])
  })

  it('carries the owner through for income rows', () => {
    const rental = buildSchedule(baseInput).find(e => e.name === 'Rental')
    expect(rental?.detail).toBe('Ethan')
  })

  it('treats amounts as positive magnitudes', () => {
    const entries = buildSchedule({
      month: '2026-06',
      incomes: [{ id: 'i', name: 'Pay', expected: -50, pay_day: 3 }],
      bills: [],
    })
    expect(entries[0].amount).toBe(50)
  })
})

describe('countUndated', () => {
  it('counts what the schedule had to leave out', () => {
    expect(countUndated(baseInput)).toEqual({ income: 1, expenses: 1 })
  })
})

describe('withRunningBalance', () => {
  it('accumulates income and subtracts expenses', () => {
    const rows = withRunningBalance(buildSchedule(baseInput))
    expect(rows.map(r => r.balance)).toEqual([1200, -600, -740, 2260, 1960])
  })

  it('honours an opening balance', () => {
    const rows = withRunningBalance(buildSchedule(baseInput), 500)
    expect(rows[0].balance).toBe(1700)
  })

  it('is empty for an empty schedule', () => {
    expect(withRunningBalance([])).toEqual([])
  })
})

describe('scheduleTotals', () => {
  it('sums income, expenses and net from dated entries only', () => {
    expect(scheduleTotals(buildSchedule(baseInput))).toEqual({
      income: 4200, expenses: 2240, net: 1960,
    })
  })
})

describe('lowestPoint', () => {
  it('finds the dip before the next paycheck', () => {
    const rows = withRunningBalance(buildSchedule(baseInput))
    expect(lowestPoint(rows)).toBe(-740)
  })

  it('accounts for the opening balance', () => {
    const rows = withRunningBalance(buildSchedule(baseInput), 1000)
    expect(lowestPoint(rows, 1000)).toBe(260)
  })

  it('is zero when nothing is scheduled', () => {
    expect(lowestPoint([], 0)).toBe(0)
  })
})

describe('ordinal', () => {
  it('formats day numbers with the right suffix', () => {
    expect(ordinal(1)).toBe('1st')
    expect(ordinal(2)).toBe('2nd')
    expect(ordinal(3)).toBe('3rd')
    expect(ordinal(4)).toBe('4th')
    expect(ordinal(11)).toBe('11th')
    expect(ordinal(12)).toBe('12th')
    expect(ordinal(13)).toBe('13th')
    expect(ordinal(21)).toBe('21st')
    expect(ordinal(22)).toBe('22nd')
    expect(ordinal(23)).toBe('23rd')
    expect(ordinal(31)).toBe('31st')
  })
})
