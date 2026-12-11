import {
  isMonth,
  monthRange,
  monthLabel,
  savingsRate,
  summarizeMonths,
  totalOf,
  yearlyTotals,
  toCsv,
} from './reports'

describe('isMonth', () => {
  it('accepts YYYY-MM', () => {
    expect(isMonth('2026-06')).toBe(true)
    expect(isMonth('2024-12')).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth('2026-00')).toBe(false)
    expect(isMonth('2026-6')).toBe(false)
    expect(isMonth('26-06')).toBe(false)
    expect(isMonth('')).toBe(false)
  })
})

describe('monthRange', () => {
  it('is inclusive of both ends', () => {
    expect(monthRange('2026-01', '2026-03')).toEqual(['2026-01', '2026-02', '2026-03'])
  })

  it('crosses year boundaries', () => {
    expect(monthRange('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
  })

  it('returns a single month when from equals to', () => {
    expect(monthRange('2026-06', '2026-06')).toEqual(['2026-06'])
  })

  it('returns nothing for a backwards or malformed range', () => {
    expect(monthRange('2026-06', '2026-01')).toEqual([])
    expect(monthRange('nope', '2026-01')).toEqual([])
  })

  it('covers several years', () => {
    expect(monthRange('2022-01', '2026-12')).toHaveLength(60)
  })
})

describe('summarizeMonths', () => {
  const months = ['2026-01', '2026-02']

  it('sums multiple rows in the same month', () => {
    const rows = summarizeMonths(
      months,
      [{ month: '2026-01', actual: 3000 }, { month: '2026-01', actual: 1500 }],
      [{ month: '2026-01', actual: 2000 }],
    )
    expect(rows[0]).toEqual({
      month: '2026-01', income: 4500, expenses: 2000, net: 2500, savingsRate: 2500 / 4500,
    })
  })

  it('reports months with no data as zero, not as missing', () => {
    const rows = summarizeMonths(months, [], [])
    expect(rows).toHaveLength(2)
    expect(rows[1]).toEqual({
      month: '2026-02', income: 0, expenses: 0, net: 0, savingsRate: null,
    })
  })

  it('ignores rows outside the requested months', () => {
    const rows = summarizeMonths(months, [{ month: '2025-12', actual: 9999 }], [])
    expect(rows[0].income).toBe(0)
  })

  it('avoids floating point drift', () => {
    const rows = summarizeMonths(
      ['2026-01'],
      [{ month: '2026-01', actual: 0.1 }, { month: '2026-01', actual: 0.2 }],
      [],
    )
    expect(rows[0].income).toBe(0.3)
  })

  it('treats null actuals as zero', () => {
    const rows = summarizeMonths(
      ['2026-01'],
      [{ month: '2026-01', actual: null as unknown as number }],
      [],
    )
    expect(rows[0].income).toBe(0)
  })

  it('goes negative when expenses exceed income', () => {
    const rows = summarizeMonths(['2026-01'], [{ month: '2026-01', actual: 100 }], [{ month: '2026-01', actual: 250 }])
    expect(rows[0].net).toBe(-150)
    expect(rows[0].savingsRate).toBe(-1.5)
  })
})

describe('savingsRate', () => {
  it('is null when there was no income', () => {
    expect(savingsRate(0, 500)).toBeNull()
  })

  it('is a fraction, not a percentage', () => {
    expect(savingsRate(1000, 800)).toBeCloseTo(0.2)
  })
})

describe('totalOf', () => {
  it('sums a period and derives its own rate', () => {
    const rows = summarizeMonths(
      ['2026-01', '2026-02'],
      [{ month: '2026-01', actual: 1000 }, { month: '2026-02', actual: 1000 }],
      [{ month: '2026-01', actual: 500 }, { month: '2026-02', actual: 1500 }],
    )
    expect(totalOf(rows)).toEqual({
      income: 2000, expenses: 2000, net: 0, savingsRate: 0,
    })
  })

  it('handles an empty period', () => {
    expect(totalOf([])).toEqual({ income: 0, expenses: 0, net: 0, savingsRate: null })
  })
})

describe('yearlyTotals', () => {
  it('groups by calendar year, oldest first', () => {
    const rows = summarizeMonths(
      ['2025-12', '2026-01', '2026-02'],
      [
        { month: '2025-12', actual: 1000 },
        { month: '2026-01', actual: 2000 },
        { month: '2026-02', actual: 3000 },
      ],
      [
        { month: '2025-12', actual: 500 },
        { month: '2026-01', actual: 1000 },
        { month: '2026-02', actual: 2000 },
      ],
    )
    const years = yearlyTotals(rows)
    expect(years.map(y => y.year)).toEqual(['2025', '2026'])
    expect(years[0].income).toBe(1000)
    expect(years[1].income).toBe(5000)
    expect(years[1].expenses).toBe(3000)
    expect(years[1].net).toBe(2000)
  })
})

describe('monthLabel', () => {
  it('formats a month with a short year', () => {
    expect(monthLabel('2026-06')).toBe("Jun '26")
    expect(monthLabel('2024-12')).toBe("Dec '24")
  })
})

describe('toCsv', () => {
  it('writes a header, one row per month, and a total', () => {
    const rows = summarizeMonths(
      ['2026-01', '2026-02'],
      [{ month: '2026-01', actual: 5000 }, { month: '2026-02', actual: 4000 }],
      [{ month: '2026-01', actual: 2500 }, { month: '2026-02', actual: 2000 }],
    )
    const lines = toCsv(rows).split('\n')
    expect(lines[0]).toBe('Month,Income,Expenses,Net,Savings rate (%)')
    expect(lines[1]).toBe('2026-01,5000.00,2500.00,2500.00,50.0')
    expect(lines[2]).toBe('2026-02,4000.00,2000.00,2000.00,50.0')
    expect(lines[3]).toBe('Total,9000.00,4500.00,4500.00,50.0')
    expect(lines).toHaveLength(4)
  })

  it('leaves the rate blank for months with no income', () => {
    const rows = summarizeMonths(['2026-01'], [], [{ month: '2026-01', actual: 120 }])
    expect(toCsv(rows).split('\n')[1]).toBe('2026-01,0.00,120.00,-120.00,')
  })

  it('keeps negative nets as negative numbers', () => {
    const rows = summarizeMonths(['2026-01'], [{ month: '2026-01', actual: 100 }], [{ month: '2026-01', actual: 175.5 }])
    expect(toCsv(rows).split('\n')[1]).toBe('2026-01,100.00,175.50,-75.50,-75.5')
  })
})
