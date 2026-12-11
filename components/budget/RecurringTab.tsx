'use client'

import { useState, useEffect } from 'react'
import {
  createRecurringPayment, updateRecurringPaymentCascade, deleteRecurringPaymentCascade,
} from '@/lib/queries/finance'
import { fmtWhole } from '@/lib/utils'
import { ordinal } from '@/lib/schedule'
import type { RecurringPayment } from '@/types'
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

export default function RecurringTab({ recurrings, setRecurrings, onChanged }: {
  recurrings: RecurringPayment[]
  setRecurrings: React.Dispatch<React.SetStateAction<RecurringPayment[]>>
  onChanged: () => void
}) {
  const { toast } = useToast()
  const [newName,   setNewName]   = useState('')
  const [newAmount, setNewAmount] = useState('')
  const [newDay,    setNewDay]    = useState('')
  const [adding,    setAdding]    = useState(false)
  const total = recurrings.reduce((s, r) => s + r.amount, 0)

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const amount = parseFloat(newAmount)
    if (!newName.trim() || !(amount > 0)) return
    const dueDay = newDay.trim() === '' ? null : parseInt(newDay, 10)
    if (dueDay !== null && (Number.isNaN(dueDay) || dueDay < 1 || dueDay > 31)) return
    setAdding(true)
    try {
      const created = await createRecurringPayment({ name: newName.trim(), amount, due_day: dueDay })
      setRecurrings(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setNewName(''); setNewAmount(''); setNewDay('')
      onChanged()
    } finally { setAdding(false) }
  }

  async function handleUpdateAmount(id: string, amount: number) {
    const updated = await updateRecurringPaymentCascade(id, { amount })
    setRecurrings(prev => prev.map(r => r.id === id ? updated : r))
    onChanged()
  }

  // Day of month the bill leaves. Empty clears it.
  async function handleDay(id: string, raw: string) {
    const trimmed = raw.trim()
    const val = trimmed === '' ? null : parseInt(trimmed, 10)
    if (val !== null && (Number.isNaN(val) || val < 1 || val > 31)) return
    try {
      const updated = await updateRecurringPaymentCascade(id, { due_day: val })
      setRecurrings(prev => prev.map(r => r.id === id ? updated : r))
      onChanged()
    } catch {
      // Most likely the due_day column doesn't exist yet.
      toast('Could not save the day — run supabase/migrations/0001_schedule_days.sql first', 'error')
    }
  }

  async function handleDelete(id: string) {
    setRecurrings(prev => prev.filter(r => r.id !== id))
    await deleteRecurringPaymentCascade(id)
    onChanged()
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[13px] font-medium" style={{ color: 'var(--color-foreground)' }}>Monthly bills</span>
        {total > 0 && <span className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--color-foreground-secondary)' }}>{fmtWhole(total)}/mo</span>}
      </div>
      <p className="text-[12px] mb-3" style={{ color: 'var(--color-muted)' }}>
        Applies to every month. Each bill shows up under fixed bills in Spending.
      </p>

      {recurrings.length === 0 ? (
        <p className="text-[13px] py-2" style={{ color: 'var(--color-muted)' }}>No recurring payments yet — add bills you pay every month.</p>
      ) : recurrings.map(r => (
        <RecurringRow key={r.id} payment={r} onUpdateAmount={handleUpdateAmount} onDay={handleDay} onDelete={handleDelete} />
      ))}

      <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-2 mt-4 pt-3" style={{ borderTop: '0.5px solid var(--color-border)' }}>
        <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Name (e.g. Rent)" className={`w-full md:flex-1 min-w-0 ${inputCls}`} style={inputStyle} />
        <div className="flex gap-2">
          <input type="number" min="1" max="31" inputMode="numeric" value={newDay} onChange={e => setNewDay(e.target.value)} placeholder="Day" aria-label="Day of month" className={`w-[64px] flex-shrink-0 ${inputCls}`} style={inputStyle} />
          <input type="number" min="0.01" step="0.01" inputMode="decimal" value={newAmount} onChange={e => setNewAmount(e.target.value)} placeholder="Amount" aria-label="Amount" className={`flex-1 md:w-[96px] md:flex-none min-w-0 ${inputCls}`} style={inputStyle} />
          <Button type="submit" size="sm" className="flex-shrink-0" disabled={!newName.trim() || !(parseFloat(newAmount) > 0) || adding}>
            {adding ? 'Adding…' : 'Add'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function RecurringRow({ payment, onUpdateAmount, onDay, onDelete }: {
  payment: RecurringPayment
  onUpdateAmount: (id: string, amount: number) => Promise<void>
  onDay: (id: string, raw: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [open,          setOpen]          = useState(false)
  const [amt,           setAmt]           = useState(String(payment.amount))
  const [day,           setDay]           = useState(payment.due_day ? String(payment.due_day) : '')
  const [saved,         setSaved]         = useState(false)
  const [savedDay,      setSavedDay]      = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => { setAmt(String(payment.amount)) }, [payment.amount])
  useEffect(() => { setDay(payment.due_day ? String(payment.due_day) : '') }, [payment.due_day])

  async function handleDay(raw: string) {
    const trimmed = raw.trim()
    const parsed  = trimmed === '' ? null : parseInt(trimmed, 10)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 1 || parsed > 31)) {
      setDay(payment.due_day ? String(payment.due_day) : '')
      return
    }
    if (parsed === payment.due_day) return
    await onDay(payment.id, trimmed)
    setSavedDay(true)
    setTimeout(() => setSavedDay(false), 1200)
  }

  async function handleSave(raw: string) {
    const val = parseFloat(raw)
    if (isNaN(val) || val <= 0 || val === payment.amount) return
    await onUpdateAmount(payment.id, val)
    setSaved(true)
    setTimeout(() => setSaved(false), 1200)
  }

  function amountStyle() {
    return {
      fontSize: '16px',
      background: 'var(--color-background)',
      border: `0.5px solid ${saved ? 'var(--color-positive)' : 'var(--color-border)'}`,
      color: 'var(--color-foreground)',
      transition: 'border-color 0.4s ease',
    }
  }

  function dayStyle() {
    return {
      fontSize: '16px',
      background: 'var(--color-background)',
      border: `0.5px solid ${savedDay ? 'var(--color-positive)' : 'var(--color-border)'}`,
      color: 'var(--color-foreground)',
      transition: 'border-color 0.4s ease',
    }
  }

  const dayLabel = payment.due_day ? ordinal(payment.due_day) : 'No day set'

  return (
    <>
      {/* Phone: name and amount, tap for the details. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="md:hidden flex w-full items-center gap-3 text-left"
        style={{ borderBottom: '0.5px solid var(--color-border)', minHeight: 52 }}
      >
        <span className="flex-1 min-w-0 py-2">
          <span className="block text-[14px] truncate" style={{ color: 'var(--color-foreground)' }}>{payment.name}</span>
          <span className="block text-[11px] truncate" style={{ color: 'var(--color-muted)' }}>{dayLabel}</span>
        </span>
        <span className="text-[14px] tabular-nums" style={{ color: 'var(--color-foreground)' }}>
          {fmtWhole(payment.amount)}
        </span>
        <span style={{ color: 'var(--color-muted)' }}><Chevron /></span>
      </button>

      {/* Desktop: inline editing. */}
      <div className="hidden md:flex items-center gap-2 py-2 group" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
        <span className="flex-1 text-[13px]" style={{ color: 'var(--color-foreground)' }}>{payment.name}</span>
        <input
          type="number" min="1" max="31" inputMode="numeric" value={day}
          onChange={e => setDay(e.target.value)}
          onBlur={e => handleDay(e.target.value)}
          placeholder="—"
          aria-label={`Day of month for ${payment.name}`}
          className="w-12 h-7 px-1 rounded-md tabular-nums text-center focus:outline-none transition-colors"
          style={dayStyle()}
        />
        <input
          type="number" min="0.01" step="0.01" value={amt}
          onChange={e => setAmt(e.target.value)}
          onBlur={e => handleSave(e.target.value)}
          aria-label={`Amount for ${payment.name}`}
          className={numCls}
          style={amountStyle()}
        />
        {confirmDelete ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onDelete(payment.id)} className="text-[11px] px-1.5 py-0.5 rounded" style={{ background: 'var(--color-negative-subtle)', color: 'var(--color-negative)' }}>Delete</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="text-[11px]" style={{ color: 'var(--color-muted)' }}>Cancel</button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="w-5 text-[16px] leading-none opacity-30 hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            aria-label={`Delete ${payment.name}`}
            style={{ color: 'var(--color-muted)' }}
          >×</button>
        )}
      </div>

      {open && (
        <Sheet title={payment.name} subtitle="Monthly bill" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3">
            <SheetField label="Amount">
              <input
                type="number" min="0.01" step="0.01" inputMode="decimal" value={amt}
                onChange={e => setAmt(e.target.value)}
                onBlur={e => handleSave(e.target.value)}
                className={sheetInputCls}
                style={amountStyle()}
              />
            </SheetField>

            <SheetField label="Day it leaves" hint="Optional. Drives the Timeline tab.">
              <input
                type="number" min="1" max="31" inputMode="numeric" value={day}
                onChange={e => setDay(e.target.value)}
                onBlur={e => handleDay(e.target.value)}
                placeholder="—"
                className={sheetInputCls}
                style={dayStyle()}
              />
            </SheetField>
          </div>

          <div className="flex items-center justify-between gap-2 mt-5 pt-3" style={{ borderTop: '0.5px solid var(--color-border)' }}>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setOpen(false); onDelete(payment.id) }}
                  className="text-[12px] px-2 py-1.5 rounded-lg"
                  style={{ background: 'var(--color-negative-subtle)', color: 'var(--color-negative)' }}
                >
                  Delete bill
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
