'use client'

import { ArrowLeft, CalendarDays, Coins, Flag, Repeat2, StickyNote, Target, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { DOMAINS, DOMAIN_MAP, type DomainId } from '@/lib/sidequest/library'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { SparkleDoodle } from './doodles'
import { Mascot } from './mascot'

export type CreateKind = 'quest' | 'goal' | 'habit' | 'budget' | 'note' | 'event'

const TILES: { kind: CreateKind; title: string; blurb: string; tint: string; icon: typeof Flag }[] = [
  { kind: 'quest', title: 'Quest', blurb: 'A one-time challenge', tint: 'bg-lime text-lime-ink', icon: Flag },
  { kind: 'goal', title: 'Goal', blurb: 'A bigger outcome', tint: 'bg-background text-foreground', icon: Target },
  { kind: 'habit', title: 'Habit', blurb: 'Repeat & build', tint: 'bg-background text-foreground', icon: Repeat2 },
  { kind: 'budget', title: 'Budget', blurb: 'Track money or set a spend limit', tint: 'bg-lavender text-lavender-ink', icon: Coins },
  { kind: 'note', title: 'Note', blurb: 'Dump ideas, plans, random thoughts', tint: 'bg-lavender text-lavender-ink', icon: StickyNote },
  { kind: 'event', title: 'Event', blurb: 'A date, test, trip or deadline', tint: 'bg-background text-foreground', icon: CalendarDays },
]

const EFFORTS = ['2 min', '10 min', '20 min', '25 min', '45 min']

interface CreateScreenProps {
  initialKind?: CreateKind | null
  onClose: () => void
  notify: (message: string) => void
}

/**
 * The dark "what are we pretending to have together today?" screen that opens
 * from the + button. Replaces the current tab while open; the bottom nav
 * switches to its dark variant.
 */
export function CreateScreen({ initialKind = null, onClose, notify }: CreateScreenProps) {
  const { state, actions } = useSideQuest()
  const [kind, setKind] = useState<CreateKind | null>(initialKind)
  const [title, setTitle] = useState('')
  const [premise, setPremise] = useState('')
  const [domain, setDomain] = useState<DomainId>(state.answers.domains[0] ?? 'study')
  const [effort, setEffort] = useState('10 min')
  const [why, setWhy] = useState('')
  const [milestones, setMilestones] = useState('')
  const [cadence, setCadence] = useState<'daily' | 'weekdays'>('daily')
  const [amount, setAmount] = useState('')
  const [moneyType, setMoneyType] = useState<'expense' | 'income'>('expense')
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')
  const [body, setBody] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [error, setError] = useState('')

  const resetFields = () => {
    setTitle('')
    setPremise('')
    setWhy('')
    setMilestones('')
    setAmount('')
    setCategory('')
    setNote('')
    setBody('')
    setStartsAt('')
    setError('')
    setEffort('10 min')
    setCadence('daily')
    setMoneyType('expense')
  }

  const finish = (message: string) => {
    resetFields()
    notify(message)
    onClose()
  }

  const chooseKind = (next: CreateKind) => {
    resetFields()
    setKind(next)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!kind) return

    if (kind === 'quest') {
      if (!title.trim()) {
        setError('that didn’t save. your quest needs a title.')
        return
      }
      actions.addUserQuest({ title, premise, domain, effort })
      finish('quest created. it is at the top of your feed.')
      return
    }
    if (kind === 'goal') {
      if (!title.trim()) {
        setError('that didn’t save. your goal needs a title.')
        return
      }
      actions.addGoal({ title, domain, why, milestones: milestones.split('\n').slice(0, 8) })
      finish('goal added. milestones earn +15 XP each.')
      return
    }
    if (kind === 'habit') {
      if (!title.trim()) {
        setError('that didn’t save. give the habit a name first.')
        return
      }
      actions.addHabit({ name: title, domain, cadence })
      finish('habit added. tiny and repeatable.')
      return
    }
    if (kind === 'budget') {
      const parsed = Number(amount.replace(',', '.'))
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10_000_000) {
        setError('that didn’t save. enter an amount bigger than zero.')
        return
      }
      actions.addMoneyEntry({ type: moneyType, amountMinor: Math.round(parsed * 100), category, note })
      finish('saved. future-you says thanks.')
      return
    }
    if (kind === 'note') {
      if (!title.trim() && !body.trim()) {
        setError('that didn’t save. write a line first.')
        return
      }
      actions.addNote({ title, body })
      finish('saved. it stays private on this device.')
      return
    }
    if (kind === 'event') {
      if (!title.trim() || !startsAt) {
        setError('that didn’t save. an event needs a title and a date.')
        return
      }
      actions.addEvent({ title, startsAt })
      finish('added to your calendar.')
    }
  }

  const activeTile = TILES.find((tile) => tile.kind === kind)

  const inputClass =
    'mt-1.5 h-13 w-full rounded-tile border-2 border-background/25 bg-background/10 px-4 text-[15px] font-semibold text-background placeholder:font-medium placeholder:text-background/40 focus-visible:outline-background'
  const labelClass = 'text-[11px] font-bold uppercase tracking-[0.14em] text-background/60'

  return (
    <div className="sq-rise min-h-full px-5 pb-6 pt-5 text-background">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={kind ? () => setKind(null) : onClose}
          aria-label={kind ? 'Back to the menu' : 'Close create'}
          className="flex size-11 items-center justify-center rounded-full text-background transition hover:bg-background/10 active:translate-y-px"
        >
          {kind ? <ArrowLeft className="size-6" strokeWidth={2.6} aria-hidden="true" /> : <X className="size-6" strokeWidth={2.6} aria-hidden="true" />}
        </button>
        <span className="rounded-full border-2 border-background/25 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-background/70">
          {activeTile ? activeTile.title : 'new'}
        </span>
      </div>

      {!kind ? (
        <>
          <div className="relative mt-2 flex items-start justify-between gap-2">
            <h1 className="sq-display max-w-[280px] text-balance text-[34px] leading-[1.02] sm:text-[38px]">
              what are we pretending to have{' '}
              <span className="mx-0.5 inline-block -rotate-1 rounded-lg bg-lime px-1.5 text-lime-ink">together</span> today?
            </h1>
            <SparkleDoodle className="absolute right-16 top-0 size-7 rotate-12 text-background" />
          </div>
          <div className="mt-3 flex justify-end">
            <span className="flex size-[104px] items-center justify-center overflow-hidden rounded-full bg-background">
              <Mascot variant="face" className="w-[96px] translate-y-1" />
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-3">
            {TILES.map((tile) => {
              const Icon = tile.icon
              return (
                <button
                  key={tile.kind}
                  type="button"
                  onClick={() => chooseKind(tile.kind)}
                  className={cn(
                    'flex min-h-[132px] flex-col items-start justify-between rounded-card p-4 text-left transition hover:-translate-y-0.5 active:translate-y-0',
                    tile.tint,
                  )}
                >
                  <Icon className="size-8" strokeWidth={2.3} aria-hidden="true" />
                  <span className="mt-3 block">
                    <span className="sq-display block text-[22px] leading-none">{tile.title}</span>
                    <span className="mt-1 block text-[12.5px] font-medium leading-snug opacity-75">{tile.blurb}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-4" noValidate>
          <h1 className="sq-display text-balance text-[30px] leading-none">{activeTile?.title}</h1>

          {kind !== 'budget' && kind !== 'note' ? (
            <div>
              <label htmlFor="create-title" className={labelClass}>
                {kind === 'event' ? 'event' : kind === 'quest' ? 'the quest' : kind === 'goal' ? 'the goal' : 'the habit'}
              </label>
              <input
                id="create-title"
                value={title}
                autoFocus
                maxLength={90}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={
                  kind === 'quest'
                    ? 'e.g. actually open the textbook'
                    : kind === 'goal'
                      ? 'e.g. pass the semester with my sanity'
                      : kind === 'habit'
                        ? 'e.g. stretch for 2 minutes'
                        : 'e.g. dentist appointment'
                }
                className={inputClass}
              />
            </div>
          ) : null}

          {kind === 'quest' ? (
            <>
              <div>
                <label htmlFor="create-premise" className={labelClass}>
                  one-line premise (optional)
                </label>
                <input
                  id="create-premise"
                  value={premise}
                  maxLength={120}
                  onChange={(event) => setPremise(event.target.value)}
                  placeholder="why it matters, in your own words"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="create-domain" className={labelClass}>
                  domain
                </label>
                <select
                  id="create-domain"
                  value={domain}
                  onChange={(event) => setDomain(event.target.value as DomainId)}
                  className={cn(inputClass, 'appearance-none')}
                >
                  {DOMAINS.map((item) => (
                    <option key={item.id} value={item.id} className="text-foreground">
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className={labelClass}>effort</span>
                <div role="group" aria-label="Effort" className="mt-2 flex flex-wrap gap-2">
                  {EFFORTS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={effort === item}
                      onClick={() => setEffort(item)}
                      className={cn(
                        'min-h-10 rounded-full border-2 px-3.5 text-[13px] font-bold transition',
                        effort === item ? 'border-lime bg-lime text-lime-ink' : 'border-background/25 text-background hover:bg-background/10',
                      )}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {kind === 'goal' ? (
            <>
              <div>
                <label htmlFor="create-why" className={labelClass}>
                  why (optional)
                </label>
                <input
                  id="create-why"
                  value={why}
                  maxLength={140}
                  onChange={(event) => setWhy(event.target.value)}
                  placeholder="the honest reason"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="create-domain" className={labelClass}>
                  domain
                </label>
                <select
                  id="create-domain"
                  value={domain}
                  onChange={(event) => setDomain(event.target.value as DomainId)}
                  className={cn(inputClass, 'appearance-none')}
                >
                  {DOMAINS.map((item) => (
                    <option key={item.id} value={item.id} className="text-foreground">
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="create-milestones" className={labelClass}>
                  milestones — one per line, 15 XP each
                </label>
                <textarea
                  id="create-milestones"
                  value={milestones}
                  rows={3}
                  onChange={(event) => setMilestones(event.target.value)}
                  placeholder={'first small step\nsecond small step'}
                  className={cn(inputClass, 'h-auto resize-none py-3 leading-relaxed')}
                />
              </div>
            </>
          ) : null}

          {kind === 'habit' ? (
            <>
              <div>
                <label htmlFor="create-domain" className={labelClass}>
                  domain
                </label>
                <select
                  id="create-domain"
                  value={domain}
                  onChange={(event) => setDomain(event.target.value as DomainId)}
                  className={cn(inputClass, 'appearance-none')}
                >
                  {DOMAINS.map((item) => (
                    <option key={item.id} value={item.id} className="text-foreground">
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className={labelClass}>cadence</span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(['daily', 'weekdays'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={cadence === option}
                      onClick={() => setCadence(option)}
                      className={cn(
                        'min-h-11 rounded-full border-2 text-[13px] font-bold transition',
                        cadence === option ? 'border-lime bg-lime text-lime-ink' : 'border-background/25 text-background hover:bg-background/10',
                      )}
                    >
                      {option === 'daily' ? 'every day' : 'weekdays'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {kind === 'budget' ? (
            <>
              <div>
                <span className={labelClass}>type</span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(['expense', 'income'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={moneyType === option}
                      onClick={() => setMoneyType(option)}
                      className={cn(
                        'min-h-11 rounded-full border-2 text-[13px] font-bold transition',
                        moneyType === option ? 'border-lime bg-lime text-lime-ink' : 'border-background/25 text-background hover:bg-background/10',
                      )}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-amount" className={labelClass}>
                    amount (₹)
                  </label>
                  <input
                    id="create-amount"
                    value={amount}
                    inputMode="decimal"
                    autoFocus
                    placeholder="0.00"
                    onChange={(event) => setAmount(event.target.value.replace(/[^\d.,]/g, '').slice(0, 12))}
                    className={cn(inputClass, 'tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="create-category" className={labelClass}>
                    category
                  </label>
                  <input
                    id="create-category"
                    value={category}
                    maxLength={30}
                    placeholder="food, books…"
                    onChange={(event) => setCategory(event.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="create-note-amount" className={labelClass}>
                  note (optional)
                </label>
                <input
                  id="create-note-amount"
                  value={note}
                  maxLength={80}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="what was it for"
                  className={inputClass}
                />
              </div>
            </>
          ) : null}

          {kind === 'note' ? (
            <>
              <div>
                <label htmlFor="create-note-title" className={labelClass}>
                  title
                </label>
                <input
                  id="create-note-title"
                  value={title}
                  autoFocus
                  maxLength={80}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="untitled note"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="create-note-body" className={labelClass}>
                  note — private, never used for ads
                </label>
                <textarea
                  id="create-note-body"
                  value={body}
                  rows={6}
                  maxLength={8000}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder="it stays on this device."
                  className={cn(inputClass, 'h-auto resize-y py-3 leading-relaxed')}
                />
              </div>
            </>
          ) : null}

          {kind === 'event' ? (
            <div>
              <label htmlFor="create-event-date" className={labelClass}>
                when
              </label>
              <input
                id="create-event-date"
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                className={inputClass}
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-tile bg-coral px-3.5 py-2.5 text-[13px] font-bold text-coral-ink">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="min-h-14 w-full rounded-full bg-lime px-4 text-[15px] font-bold text-lime-ink transition hover:brightness-95 active:translate-y-px"
          >
            {kind === 'goal'
              ? 'save goal'
              : kind === 'habit'
                ? 'save habit'
                : kind === 'event'
                  ? 'add event'
                  : kind === 'budget'
                    ? 'add to budget'
                    : 'save'}
          </button>
          <p className="pb-1 text-center text-[12px] font-medium text-background/50">
            adding to {DOMAIN_MAP[domain].label} · {state.answers.name || 'your'} arc
          </p>
        </form>
      )}
    </div>
  )
}
