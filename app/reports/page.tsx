'use client'

import Card from '@/components/ui/Card'

/**
 * Placeholder while the report is reworked. The aggregation logic and the CSV
 * route (/api/reports/income-expenses) are still in place and tested — this is
 * only the surface, so turning it back on means restoring this page.
 */
export default function ReportsPage() {
  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <h1 className="text-[20px] font-medium mb-5" style={{ color: 'var(--color-foreground)' }}>
        Reports
      </h1>

      <Card>
        <div className="py-10 text-center">
          <p className="font-serif text-[20px] mb-2" style={{ color: 'var(--color-foreground)' }}>
            Coming soon
          </p>
          <p className="text-[13px] max-w-[34ch] mx-auto" style={{ color: 'var(--color-muted)' }}>
            Income against expenses over time, year by year, with a download for your own records.
          </p>
        </div>
      </Card>

      <p className="text-[11px] mt-4" style={{ color: 'var(--color-muted)' }}>
        Until then, the Budget page and its Timeline tab show the month you are in.
      </p>
    </div>
  )
}
