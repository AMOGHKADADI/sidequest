'use client'

import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'

import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from './sheet'

const CATEGORY_SUGGESTIONS = ['food', 'transport', 'books', 'subscriptions', 'fun', 'allowance', 'salary', 'other']

function formatMoney(minor: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100)
}

const inputClass =
  'mt-1 h-12 w-full rounded-tile border-2 border-card-line bg-background px-3.5 text-[14px] font-semibold text-foreground placeholder:font-medium placeholder:text-muted-foreground'
const labelClass = 'text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground'

/* ------------------------------------------------------------------ */
/* Notes — private, never used for ad targeting                        */
/* ------------------------------------------------------------------ */

interface SheetProps {
  open: boolean
  onClose: () => void
  notify: (message: string) => void
}

export function NotesSheet({ open, onClose, notify }: SheetProps) {
  const { state, actions } = useSideQuest()
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')

  useEffect(() => {
    if (!open) setEditing(null)
  }, [open])

  const startNew = () => {
    setTitle('')
    setBody('')
    setEditing({ id: null })
  }

  const startEdit = (id: string) => {
    const note = state.notes.find((entry) => entry.id === id)
    if (!note) return
    setTitle(note.title)
    setBody(note.body)
    setEditing({ id })
  }

  const save = () => {
    if (!title.trim() && !body.trim()) {
      notify('nothing to save yet. write a line first.')
      return
    }
    if (editing?.id) actions.updateNote(editing.id, { title, body })
    else actions.addNote({ title, body })
    notify('saved. future-you says thanks.')
    setEditing(null)
  }

  const remove = () => {
    if (!editing?.id) return
    actions.deleteNote(editing.id)
    notify('deleted. gone.')
    setEditing(null)
  }

  const editingNote = editing?.id ? state.notes.find((entry) => entry.id === editing.id) : null

  return (
    <Sheet open={open} onClose={onClose} title={editing ? (editingNote ? 'edit note' : 'new note') : 'notes'} eyebrow="private · no ads · never used for targeting" surface="note_editor">
      {editing ? (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-2 text-[12px] font-bold uppercase tracking-wide text-muted-foreground transition hover:bg-muted"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            all notes
          </button>
          <div>
            <label htmlFor="note-title" className={labelClass}>
              title
            </label>
            <input id="note-title" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} placeholder="untitled note" className={inputClass} />
          </div>
          <div>
            <label htmlFor="note-body" className={labelClass}>
              note
            </label>
            <textarea
              id="note-body"
              value={body}
              rows={9}
              maxLength={8000}
              onChange={(event) => setBody(event.target.value)}
              placeholder="brain dump, plan, rant. it stays here."
              className={cn(inputClass, 'h-auto resize-y py-3 font-medium leading-relaxed')}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              onClick={save}
              className="min-h-12 flex-1 rounded-full bg-lime text-[14px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
            >
              save note
            </button>
            {editingNote ? (
              <button
                type="button"
                onClick={remove}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-card-line bg-background px-4 text-[14px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
              >
                <Trash2 className="size-4" aria-hidden="true" />
                delete
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={startNew}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-lime px-4 text-[14px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
          >
            <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
            new note
          </button>
          {state.notes.length === 0 ? (
            <p className="rounded-tile border-2 border-dashed border-border bg-card px-4 py-5 text-center text-[13px] font-medium leading-relaxed text-muted-foreground">
              no notes yet. your thoughts are safe here — no ads, no targeting, no sharing.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {state.notes.map((note) => (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => startEdit(note.id)}
                    className="w-full rounded-tile border-2 border-border bg-card px-3.5 py-3 text-left transition hover:bg-muted"
                  >
                    <span className="block truncate text-[14px] font-bold">{note.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-pretty text-[12.5px] font-medium leading-snug text-muted-foreground">
                      {note.body || 'empty note'}
                    </span>
                    <span className="mt-1.5 block text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                      edited {new Date(note.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */
/* Money — protected surface, no ads, safe minor-unit amounts          */
/* ------------------------------------------------------------------ */

export function MoneySheet({ open, onClose, notify }: SheetProps) {
  const { state, actions } = useSideQuest()
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setError('')
      setAmount('')
      setNote('')
      setCategory('')
    }
  }, [open])

  const monthStart = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  }, [])

  const monthTotals = useMemo(() => {
    let spent = 0
    let income = 0
    for (const entry of state.money) {
      if (new Date(entry.occurredAt).getTime() < monthStart) continue
      if (entry.type === 'expense') spent += entry.amountMinor
      else income += entry.amountMinor
    }
    return { spent, income }
  }, [state.money, monthStart])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = Number(amount.replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('that didn’t save. enter an amount bigger than zero.')
      return
    }
    if (parsed > 10_000_000) {
      setError('that didn’t save. that amount looks like a typo.')
      return
    }
    setError('')
    actions.addMoneyEntry({ type, amountMinor: Math.round(parsed * 100), category: category.trim() || 'misc', note })
    setAmount('')
    setNote('')
    setCategory('')
    notify('saved. future-you says thanks.')
  }

  return (
    <Sheet open={open} onClose={onClose} title="money" eyebrow="private · no ads · never used for targeting" surface="money">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-tile bg-coral p-3.5 text-coral-ink">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] opacity-70">spent this month</p>
          <p className="sq-display mt-1 text-[24px] tabular-nums">{formatMoney(monthTotals.spent)}</p>
        </div>
        <div className="rounded-tile bg-lime p-3.5 text-lime-ink">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] opacity-70">money in this month</p>
          <p className="sq-display mt-1 text-[24px] tabular-nums">{formatMoney(monthTotals.income)}</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 rounded-tile border-2 border-border bg-card p-3.5" noValidate>
        <fieldset>
          <legend className={labelClass}>type</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(['expense', 'income'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={type === option}
                onClick={() => setType(option)}
                className={cn(
                  'min-h-11 rounded-full border-2 border-card-line text-[12px] font-bold uppercase tracking-wide transition',
                  type === option ? 'bg-lime text-lime-ink' : 'bg-background text-foreground hover:bg-muted',
                )}
              >
                {option}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="money-amount" className={labelClass}>
            amount (₹)
          </label>
          <input
            id="money-amount"
            value={amount}
            inputMode="decimal"
            placeholder="0.00"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'money-error' : undefined}
            onChange={(event) => setAmount(event.target.value.replace(/[^\d.,]/g, '').slice(0, 12))}
            className={cn(inputClass, 'tabular-nums')}
          />
        </div>

        <div>
          <label htmlFor="money-category" className={labelClass}>
            category
          </label>
          <input
            id="money-category"
            value={category}
            list="money-categories"
            maxLength={30}
            placeholder="food, transport, fun…"
            onChange={(event) => setCategory(event.target.value)}
            className={inputClass}
          />
          <datalist id="money-categories">
            {CATEGORY_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="money-note" className={labelClass}>
            note (optional)
          </label>
          <input
            id="money-note"
            value={note}
            maxLength={80}
            placeholder="what was it for"
            onChange={(event) => setNote(event.target.value)}
            className={inputClass}
          />
        </div>

        {error ? (
          <p id="money-error" role="alert" className="rounded-tile bg-coral px-3 py-2 text-[13px] font-bold text-coral-ink">
            {error}
          </p>
        ) : null}

        <button type="submit" className="min-h-12 rounded-full bg-lime px-4 text-[14px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px">
          add entry
        </button>
      </form>

      <h3 className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">recent</h3>
      {state.money.length === 0 ? (
        <p className="mt-2 rounded-tile border-2 border-dashed border-border px-4 py-4 text-center text-[13px] text-muted-foreground">
          nothing tracked yet. awareness, not judgement.
        </p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {state.money.slice(0, 30).map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 rounded-tile border-2 border-border bg-card px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">
                  {entry.category}
                  {entry.note ? <span className="font-medium text-muted-foreground"> · {entry.note}</span> : null}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {new Date(entry.occurredAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </p>
              </div>
              <p className={cn('shrink-0 text-[14px] font-bold tabular-nums', entry.type === 'income' && 'underline decoration-lime decoration-[3px] underline-offset-4')}>
                {entry.type === 'income' ? '+' : '−'}
                {formatMoney(entry.amountMinor)}
              </p>
              <button
                type="button"
                aria-label={`Delete ${entry.category} entry`}
                onClick={() => {
                  actions.deleteMoneyEntry(entry.id)
                  notify('entry deleted.')
                }}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */
/* Events — dates, tests, trips, deadlines                             */
/* ------------------------------------------------------------------ */

export function EventsSheet({ open, onClose, notify }: SheetProps) {
  const { state, actions } = useSideQuest()
  const sorted = useMemo(() => [...state.events].sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [state.events])

  return (
    <Sheet open={open} onClose={onClose} title="events" eyebrow="dates, tests, trips, deadlines" surface="dialog">
      {sorted.length === 0 ? (
        <p className="rounded-tile border-2 border-dashed border-border px-4 py-5 text-center text-[13px] leading-relaxed text-muted-foreground">
          nothing on the calendar. add one from the + menu when something has a date.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sorted.map((event) => {
            const date = new Date(event.startsAt)
            const upcoming = date.getTime() >= Date.now()
            return (
              <li key={event.id} className={cn('flex items-center gap-3 rounded-tile border-2 border-card-line px-3.5 py-3', upcoming ? 'bg-lavender text-lavender-ink' : 'bg-muted text-muted-foreground')}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold">{event.title}</p>
                  <p className="text-[12px] font-semibold opacity-75">
                    {date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', weekday: 'short' })} ·{' '}
                    {date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete event: ${event.title}`}
                  onClick={() => {
                    actions.deleteEvent(event.id)
                    notify('event deleted.')
                  }}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-background/40"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}
