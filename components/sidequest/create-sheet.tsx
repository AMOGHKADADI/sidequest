'use client'

import {
  ArrowLeft,
  CalendarDays,
  Flag,
  NotebookPen,
  Repeat,
  ScrollText,
  Wallet,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import { DOMAIN_LABELS, type QuestDomain } from '@/lib/sidequest/library'
import { XP_RULES, useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from './sheet'

export type CreateKind = 'quest' | 'goal' | 'habit' | 'note' | 'money' | 'event'

const TILES: { kind: CreateKind; title: string; blurb: string; tint: string; icon: typeof Flag }[] = [
  { kind: 'quest', title: 'my quest', blurb: 'one thing. do it today.', tint: 'bg-lime text-lime-ink', icon: ScrollText },
  { kind: 'goal', title: 'goal', blurb: 'bigger arc, with milestones.', tint: 'bg-lavender text-lavender-ink', icon: Flag },
  { kind: 'habit', title: 'habit', blurb: 'tiny and repeatable.', tint: 'bg-paper-tone text-paper-tone-ink', icon: Repeat },
  { kind: 'money', title: 'budget entry', blurb: 'log a spend or income.', tint: 'bg-coral text-coral-ink', icon: Wallet },
  { kind: 'note', title: 'note', blurb: 'private. never targeted.', tint: 'bg-paper-tone text-paper-tone-ink', icon: NotebookPen },
  { kind: 'event', title: 'event', blurb: 'put it on the calendar.', tint: 'bg-lavender text-lavender-ink', icon: CalendarDays },
]

const EFFORTS = ['2 min', '10 min', '20 min', '25 min', '45 min']
const DOMAIN_OPTIONS: QuestDomain[] = ['study', 'money', 'body', 'creative', 'career', 'irl', 'chaos', 'home']

interface CreateSheetProps {
  open: boolean
  initialKind?: CreateKind | null
  onClose: () => void
  notify: (message: string) => void
}

export function CreateSheet({ open, initialKind = null, onClose, notify }: CreateSheetProps) {
  const { actions } = useSideQuest()
  const [kind, setKind] = useState<CreateKind | null>(null)

  const [title, setTitle] = useState('')
  const [premise, setPremise] = useState('')
  const [domain, setDomain] = useState<QuestDomain>('study')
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

  useEffect(() => {
    if (!open) return
    setKind(initialKind ?? null)
    setError('')
  }, [open, initialKind])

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
    setDomain('study')
    setCadence('daily')
    setMoneyType('expense')
  }

  const finish = (message: string) => {
    resetFields()
    setKind(null)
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
      finish('quest created. it is yours now.')
      return
    }
    if (kind === 'goal') {
      if (!title.trim()) {
        setError('that didn’t save. your goal needs a title.')
        return
      }
      actions.addGoal({ title, domain, why, milestones: milestones.split('\n').slice(0, 8) })
      finish('goal added. milestones earn +' + XP_RULES.milestone + ' XP each.')
      return
    }
    if (kind === 'habit') {
      if (!title.trim()) {
        setError('that didn’t save. give the habit a name first.')
        return
      }
      actions.addHabit({ name: title, cadence })
      finish('habit added. small and repeatable.')
      return
    }
    if (kind === 'note') {
      if (!title.trim() && !body.trim()) {
        setError('that didn’t save. write a line first.')
        return
      }
      actions.addNote({ title, body })
      finish('saved. future-you says thanks.')
      return
    }
    if (kind === 'money') {
      const parsed = Number(amount.replace(',', '.'))
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10_000_000) {
        setError('that didn’t save. enter an amount bigger than zero.')
        return
      }
      actions.addMoneyEntry({ type: moneyType, amountMinor: Math.round(parsed * 100), category, note })
      finish('saved. future-you says thanks.')
      return
    }
    if (kind === 'event') {
      if (!title.trim() || !startsAt) {
        setError('that didn’t save. an event needs a title and a date.')
        return
      }
      actions.addEvent({ title, startsAt })
      finish('added to the calendar.')
    }
  }

  const activeTile = TILES.find((tile) => tile.kind === kind)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={activeTile ? activeTile.title : 'Make new side quest'}
      eyebrow={activeTile ? activeTile.blurb : 'what are we getting into today?'}
      surface="create_sheet"
    >
      {!kind ? (
        <div className="grid grid-cols-2 gap-3">
          {TILES.map((tile) => {
            const Icon = tile.icon
            return (
              <button
                key={tile.kind}
                type="button"
                onClick={() => chooseKind(tile.kind)}
                className="sq-card-shadow flex min-h-[124px] flex-col items-start justify-between rounded-card border border-card-line bg-card p-4 text-left text-card-foreground transition hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
              >
                <span className={cn('flex size-10 items-center justify-center rounded-tile', tile.tint)}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="mt-3 block">
                  <span className="sq-display block text-[17px] leading-tight">{tile.title}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">{tile.blurb}</span>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <button
            type="button"
            onClick={() => setKind(null)}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-2 text-xs font-bold uppercase tracking-wide text-muted-foreground transition hover:bg-muted"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            pick something else
          </button>

          {kind !== 'money' && kind !== 'note' ? (
            <div>
              <label htmlFor="create-title" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                {kind === 'event' ? 'event' : kind === 'quest' ? 'quest' : kind === 'goal' ? 'goal' : 'habit'}
              </label>
              <input
                id="create-title"
                value={title}
                autoFocus
                maxLength={kind === 'quest' ? 80 : 90}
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
                className="mt-1 h-12 w-full rounded-tile border border-border bg-background px-3.5 text-sm font-semibold text-foreground placeholder:font-normal placeholder:text-muted-foreground"
              />
            </div>
          ) : null}

          {kind === 'quest' ? (
            <>
              <div>
                <label htmlFor="create-premise" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  one-line premise (optional)
                </label>
                <input
                  id="create-premise"
                  value={premise}
                  maxLength={120}
                  onChange={(event) => setPremise(event.target.value)}
                  placeholder="why it matters, in your own words"
                  className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-domain" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    domain
                  </label>
                  <select
                    id="create-domain"
                    value={domain}
                    onChange={(event) => setDomain(event.target.value as QuestDomain)}
                    className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm text-foreground"
                  >
                    {DOMAIN_OPTIONS.map((item) => (
                      <option key={item} value={item}>
                        {DOMAIN_LABELS[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">effort</span>
                  <div role="group" aria-label="Effort" className="mt-1.5 flex flex-wrap gap-1.5">
                    {EFFORTS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={effort === item}
                        onClick={() => setEffort(item)}
                        className={cn(
                          'min-h-9 rounded-full border px-2.5 text-[11.5px] font-bold transition',
                          effort === item
                            ? 'border-card-line bg-primary text-primary-foreground'
                            : 'border-border bg-card text-card-foreground hover:bg-muted',
                        )}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {kind === 'goal' ? (
            <>
              <div>
                <label htmlFor="create-why" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  why (optional)
                </label>
                <input
                  id="create-why"
                  value={why}
                  maxLength={140}
                  onChange={(event) => setWhy(event.target.value)}
                  placeholder="the honest reason"
                  className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
              </div>
              <div>
                <label htmlFor="create-domain" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  domain
                </label>
                <select
                  id="create-domain"
                  value={domain}
                  onChange={(event) => setDomain(event.target.value as QuestDomain)}
                  className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm text-foreground"
                >
                  {DOMAIN_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {DOMAIN_LABELS[item]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="create-milestones" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  milestones (one per line, {XP_RULES.milestone} XP each)
                </label>
                <textarea
                  id="create-milestones"
                  value={milestones}
                  rows={3}
                  onChange={(event) => setMilestones(event.target.value)}
                  placeholder={'first small step\nsecond small step'}
                  className="mt-1 w-full resize-none rounded-tile border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </>
          ) : null}

          {kind === 'habit' ? (
            <div>
              <label htmlFor="create-cadence" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                cadence
              </label>
              <select
                id="create-cadence"
                value={cadence}
                onChange={(event) => setCadence(event.target.value as 'daily' | 'weekdays')}
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm text-foreground"
              >
                <option value="daily">every day</option>
                <option value="weekdays">weekdays</option>
              </select>
            </div>
          ) : null}

          {kind === 'money' ? (
            <>
              <fieldset>
                <legend className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">type</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(['expense', 'income'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={moneyType === option}
                      onClick={() => setMoneyType(option)}
                      className={cn(
                        'min-h-11 rounded-btn border text-xs font-bold uppercase tracking-wide transition',
                        moneyType === option
                          ? 'border-card-line bg-primary text-primary-foreground'
                          : 'border-border bg-card text-card-foreground hover:bg-muted',
                      )}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-amount" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    amount (₹)
                  </label>
                  <input
                    id="create-amount"
                    value={amount}
                    inputMode="decimal"
                    autoFocus
                    placeholder="0.00"
                    onChange={(event) => setAmount(event.target.value.replace(/[^\d.,]/g, '').slice(0, 12))}
                    className="mt-1 h-12 w-full rounded-tile border border-border bg-background px-3.5 text-sm font-semibold tabular-nums text-foreground placeholder:text-muted-foreground"
                  />
                </div>
                <div>
                  <label htmlFor="create-category" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    category
                  </label>
                  <input
                    id="create-category"
                    value={category}
                    maxLength={30}
                    placeholder="food, books…"
                    onChange={(event) => setCategory(event.target.value)}
                    className="mt-1 h-12 w-full rounded-tile border border-border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="create-money-note" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  note (optional)
                </label>
                <input
                  id="create-money-note"
                  value={note}
                  maxLength={80}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="what was it for"
                  className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </>
          ) : null}

          {kind === 'note' ? (
            <>
              <div>
                <label htmlFor="create-note-title" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  title
                </label>
                <input
                  id="create-note-title"
                  value={title}
                  autoFocus
                  maxLength={80}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="untitled note"
                  className="mt-1 h-12 w-full rounded-tile border border-border bg-background px-3.5 text-sm font-semibold text-foreground placeholder:font-normal placeholder:text-muted-foreground"
                />
              </div>
              <div>
                <label htmlFor="create-note-body" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  note
                </label>
                <textarea
                  id="create-note-body"
                  value={body}
                  rows={6}
                  maxLength={8000}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder="it stays on this device and is never used for ads."
                  className="mt-1 w-full resize-y rounded-tile border border-border bg-background px-3.5 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </>
          ) : null}

          {kind === 'event' ? (
            <div>
              <label htmlFor="create-event-date" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                when
              </label>
              <input
                id="create-event-date"
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                className="mt-1 h-12 w-full rounded-tile border border-border bg-background px-3.5 text-sm text-foreground"
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-tile bg-destructive/20 px-3 py-2 text-[12.5px] font-medium text-foreground">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="min-h-12 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-95 active:translate-y-px"
          >
            {kind === 'goal' ? 'save goal' : kind === 'habit' ? 'save habit' : kind === 'event' ? 'add event' : 'save'}
          </button>
        </form>
      )}
    </Sheet>
  )
}
