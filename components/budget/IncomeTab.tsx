'use client'

import { useState, useEffect } from 'react'
import { createIncomeSource, updateIncomeSource, deleteIncomeSource } from '@/lib/queries/finance'
import { fmtWhole } from '@/lib/utils'
import { ordinal } from '@/lib/schedule'
import type { IncomeSource } from '@/types'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Sheet, { SheetField } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'

const inputCls = 'h-8 px-3 rounded-lg focus:outline-none transition-colors'
const inputStyle = { fontSize: '16px', background: 'var(--color-background)', border: '0.5px solid var(--color-border)', color: 'var(--color-foreground)' }
const numCls = 'w-[88px] h-7 px-2 rounded-md tabular-nums text-right focus:outline-none transition-colors'
const sheetInputCls = 'w-full h-10 px-3 rounded-lg focus:outline-none transition-colors'

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 6 15 12 9 18" />
    </svg>
  )
}

export default function IncomeTab({ month, incomes, setIncomes, owners, bankSums }: {
  month: string
  incomes: IncomeSource[]
  setIncomes: React.Dispatch<React.SetStateAction<IncomeSource[]>>
  owners: string[]
  bankSums: { income_source_id: string; total: number }[]
}) {
  const { toast } = useToast()
  const [newOwner, setNewOwner] = useState('')
  const [newName,  setNewName]  = useState('')
  const [adding,   setAdding]   = useState(false)
  const [syncing,  setSyncing]  = useState(false)

  useEffect(() => { if (owners.length > 0 && !newOwner) setNewOwner(owners[0]) }, [owners, newOwner])

  const hasBankSums = bankSums.some(b => incomes.find(i => i.id === b.income_source_id))

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    setAdding(true)
    try {
      const created = await createIncomeSource({ owner: newOwner, name: newName.trim(), month, expected: 0, actual: 0 })
      setIncomes(prev => [...prev, created])
      setNewName('')
    } finally { setAdding(false) }
  }

  async function handleUpdate(id: string, field: 'expected' | 'actual', raw: string) {
    const val = parseFloat(raw)
    if (isNaN(val) || val < 0) return
    const updated = await updateIncomeSource(id, { [field]: val })
    setIncomes(prev => prev.map(i => i.id === id ? updated : i))
  }

  // Day of month the income lands. Empty clears it rather than saving 0.
  async function handleDay(id: string, raw: string) {
    const trimmed = raw.trim()
    const val = trimmed === '' ? null : parseInt(trimmed, 10)
    if (val !== null && (Number.isNaN(val) || val < 1 || val > 31)) return
    try {
      const updated = await updateIncomeSource(id, { pay_day: val })
      setIncomes(prev => prev.map(i => i.id === id ? updated : i))
    } catch {
      // Most likely the pay_day column doesn't exist yet.
      toast('Could not save the day — run supabase/migrations/0001_schedule_days.sql first', 'error')
    }
  }

  async function handleSyncActuals() {
    setSyncing(true)
    try {
      const toSync = incomes.filter(i => bankSums.find(b => b.income_source_id === i.id))
      const updated = await Promise.all(
        toSync.map(i => updateIncomeSource(i.id, { actual: bankSums.find(b => b.income_source_id === i.id)!.total }))
      )
      setIncomes(prev => prev.map(i => updated.find(u => u.id === i.id) ?? i))
      toast(`Updated ${updated.length} income ${updated.length === 1 ? 'source' : 'sources'} from bank`, 'success')
    } catch {
      toast('Failed to sync — please try again', 'error')
    } finally {
      setSyncing(false)
    }
  }

  const total = incomes.reduce((s, i) => s + i.expected, 0)
  const totalActual = incomes.reduce((s, i) => s + i.actual, 0)

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <span className="text-[13px] font-medium" style={{ color: 'var(--color-foreground)' }}>Income sources</span>
        {hasBankSums && (
          <button
            type="button"
            onClick={handleSyncActuals}
            disabled={syncing}
            className="text-[11px] disabled:opacity-40"
            style={{ color: 'var(--color-primary)' }}
          >
            {syncing ? 'Syncing…' : 'Sync from bank'}
          </button>
        )}
      </div>

      {/* Column headers are desktop-only; the phone shows a summary row instead. */}
      <div className="hidden md:flex items-center gap-2 pb-2 mb-1" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
        <span className="flex-1 text-[11px]" style={{ color: 'var(--color-muted)' }}>Source</span>
        <span className="w-12 text-[11px] text-center" style={{ color: 'var(--color-muted)' }}>Day</span>
        <span className="w-[88px] text-[11px] text-right" style={{ color: 'var(--color-muted)' }}>Expected</span>
        <span className="w-[88px] text-[11px] text-right" style={{ color: 'var(--color-muted)' }}>Actual</span>
        <span className="w-5" />
      </div>

      {incomes.length === 0 ? (
        <p className="text-[13px] py-2" style={{ color: 'var(--color-muted)' }}>No income sources for this month yet — add one below.</p>
      ) : (
        <>
          {incomes.map(inc => (
            <IncomeRow
              key={inc.id} source={inc}
              onUpdate={handleUpdate}
              onDay={handleDay}
              onDelete={async (id) => { setIncomes(prev => prev.filter(i => i.id !== id)); await deleteIncomeSource(id) }}
            />
          ))}

          <div className="hidden md:flex items-center gap-2 pt-2 mt-1" style={{ borderTop: '0.5px solid var(--color-border)' }}>
            <span className="flex-1 text-[12px] font-medium" style={{ color: 'var(--color-foreground)' }}>Total</span>
            <span className="w-12" />
            <span className="w-[88px] text-[12px] font-medium tabular-nums text-right" style={{ color: 'var(--color-foreground)' }}>{fmtWhole(total)}</span>
            <span className="w-[88px] text-[12px] font-medium tabular-nums text-right" style={{ color: 'var(--color-foreground)' }}>{fmtWhole(totalActual)}</span>
            <span className="w-5" />
          </div>

          <div className="flex items-center justify-between pt-3 md:hidden" style={{ borderTop: '0.5px solid var(--color-border)' }}>
            <span className="text-[12px] font-medium" style={{ color: 'var(--color-foreground)' }}>Total</span>
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--color-foreground-secondary)' }}>
              {fmtWhole(total)} expected · {fmtWhole(totalActual)} actual
            </span>
          </div>
        </>
      )}

      <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-2 mt-4 pt-3" style={{ borderTop: '0.5px solid var(--color-border)' }}>
        <div className="flex gap-2 min-w-0">
          {owners.length > 0 && (
            <select value={newOwner} onChange={e => setNewOwner(e.target.value)} className={`w-[88px] flex-shrink-0 ${inputCls}`} style={inputStyle} aria-label="Owner">
              {owners.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          )}
          <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Source name" className={`flex-1 min-w-0 ${inputCls}`} style={inputStyle} />
        </div>
        <Button type="submit" size="sm" className="w-full md:w-auto flex-shrink-0" disabled={!newName.trim() || adding}>
          {adding ? 'Adding…' : 'Add'}
        </Button>
      </form>
    </Card>
  )
}

function IncomeRow({ source, onUpdate, onDay, onDelete }: {
  source: IncomeSource
  onUpdate: (id: string, f: 'expected' | 'actual', v: string) => Promise<void>
  onDay: (id: string, v: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [open,          setOpen]          = useState(false)
  const [exp,           setExp]           = useState(String(source.expected))
  const [act,           setAct]           = useState(String(source.actual))
  const [day,           setDay]           = useState(source.pay_day ? String(source.pay_day) : '')
  const [savedField,    setSavedField]    = useState<'expected' | 'actual' | 'day' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => { setExp(String(source.expected)) }, [source.expected])
  useEffect(() => { setAct(String(source.actual))   }, [source.actual])
  useEffect(() => { setDay(source.pay_day ? String(source.pay_day) : '') }, [source.pay_day])

  async function handleSave(field: 'expected' | 'actual', raw: string) {
    await onUpdate(source.id, field, raw)
    setSavedField(field)
    setTimeout(() => setSavedField(null), 1200)
  }

  async function handleDay(raw: string) {
    const trimmed = raw.trim()
    const parsed  = trimmed === '' ? null : parseInt(trimmed, 10)
    // Reject nonsense rather than writing it, and snap the field back.
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 1 || parsed > 31)) {
      setDay(source.pay_day ? String(source.pay_day) : '')
      return
    }
    if (parsed === source.pay_day) return
    await onDay(source.id, trimmed)
    setSavedField('day')
    setTimeout(() => setSavedField(null), 1200)
  }

  function fieldStyle(field: 'expected' | 'actual' | 'day') {
    return {
      fontSize: '16px',
      background: 'var(--color-background)',
      border: `0.5px solid ${savedField === field ? 'var(--color-positive)' : 'var(--color-border)'}`,
      color: 'var(--color-foreground)',
      transition: 'border-color 0.4s ease',
    }
  }

  const dayLabel = source.pay_day ? ` · ${ordinal(source.pay_day)}` : ''

  return (
    <>
      {/* Phone: one line per source, tap for the numbers. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="md:hidden flex w-full items-center gap-3 text-left"
        style={{ borderBottom: '0.5px solid var(--color-border)', minHeight: 52 }}
      >
        <span className="flex-1 min-w-0 py-2">
          <span className="block text-[14px] truncate" style={{ color: 'var(--color-foreground)' }}>{source.name}</span>
          <span className="block text-[11px] truncate" style={{ color: 'var(--color-muted)' }}>
            {source.owner}{dayLabel}
          </span>
        </span>
        <span className="text-[14px] tabular-nums" style={{ color: 'var(--color-foreground)' }}>
          {fmtWhole(source.expected)}
        </span>
        <span style={{ color: 'var(--color-muted)' }}><Chevron /></span>
      </button>

      {/* Desktop: everything editable in place. */}
      <div className="hidden md:flex items-center gap-2 py-2 group" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
        <div className="flex-1 min-w-0">
          <span className="text-[13px]" style={{ color: 'var(--color-foreground)' }}>{source.name}</span>
          <span className="ml-2 text-[11px]" style={{ color: 'var(--color-muted)' }}>{source.owner}</span>
        </div>
        <input
          type="number" min="1" max="31" inputMode="numeric" value={day}
          onChange={e => setDay(e.target.value)}
          onBlur={e => handleDay(e.target.value)}
          placeholder="—"
          aria-label={`Day of month for ${source.name}`}
          className="w-12 h-7 px-1 rounded-md tabular-nums text-center focus:outline-none transition-colors"
          style={fieldStyle('day')}
        />
        <input type="number" min="0" step="0.01" value={exp} onChange={e => setExp(e.target.value)} onBlur={e => handleSave('expected', e.target.value)} aria-label={`Expected for ${source.name}`} className={numCls} style={fieldStyle('expected')} />
        <input type="number" min="0" step="0.01" value={act} onChange={e => setAct(e.target.value)} onBlur={e => handleSave('actual',   e.target.value)} aria-label={`Actual for ${source.name}`}   className={numCls} style={fieldStyle('actual')} />
        {confirmDelete ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onDelete(source.id)} className="text-[11px] px-1.5 py-0.5 rounded" style={{ background: 'var(--color-negative-subtle)', color: 'var(--color-negative)' }}>Delete</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="text-[11px]" style={{ color: 'var(--color-muted)' }}>Cancel</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="w-5 text-[16px] leading-none opacity-30 hover:opacity-100 focus-visible:opacity-100 transition-opacity" aria-label={`Delete ${source.name}`} style={{ color: 'var(--color-muted)' }}>×</button>
        )}
      </div>

      {open && (
        <Sheet title={source.name} subtitle={source.owner} onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3">
            <SheetField label="Expected">
              <input
                type="number" min="0" step="0.01" inputMode="decimal" value={exp}
                onChange={e => setExp(e.target.value)}
                onBlur={e => handleSave('expected', e.target.value)}
                className={sheetInputCls}
                style={fieldStyle('expected')}
              />
            </SheetField>

            <SheetField label="Actual" hint="What actually landed. Leave at 0 until it does.">
              <input
                type="number" min="0" step="0.01" inputMode="decimal" value={act}
                onChange={e => setAct(e.target.value)}
                onBlur={e => handleSave('actual', e.target.value)}
                className={sheetInputCls}
                style={fieldStyle('actual')}
              />
            </SheetField>

            <SheetField label="Day it lands" hint="Optional. Drives the Timeline tab.">
              <input
                type="number" min="1" max="31" inputMode="numeric" value={day}
                onChange={e => setDay(e.target.value)}
                onBlur={e => handleDay(e.target.value)}
                placeholder="—"
                className={sheetInputCls}
                style={fieldStyle('day')}
              />
            </SheetField>
          </div>

          <div className="flex items-center justify-between gap-2 mt-5 pt-3" style={{ borderTop: '0.5px solid var(--color-border)' }}>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setOpen(false); onDelete(source.id) }}
                  className="text-[12px] px-2 py-1.5 rounded-lg"
                  style={{ background: 'var(--color-negative-subtle)', color: 'var(--color-negative)' }}
                >
                  Delete source
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="text-[12px]" style={{ color: 'var(--color-muted)' }}>Cancel</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="text-[12px] py-1.5" style={{ color: 'var(--color-muted)' }}>
                Delete
              </button>
            )}
            <Button type="button" size="sm" onClick={() => setOpen(false)}>Done</Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
