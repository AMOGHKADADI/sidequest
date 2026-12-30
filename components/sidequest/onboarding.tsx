'use client'

import { ArrowLeft, ArrowRight, Check, Clock, Sparkles } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import { DOMAINS, DOMAIN_MAP, STATUS_OPTIONS, type DomainId } from '@/lib/sidequest/library'
import {
  EMPTY_ANSWERS,
  TIME_BUDGETS,
  dailyQuestCount,
  generateDailyQuests,
  generatePlan,
  localDateKey,
  type OnboardingAnswers,
} from '@/lib/sidequest/plan'
import { WIN_MAX_LENGTH } from '@/lib/sidequest/win-interview'
import { cn } from '@/lib/utils'

import { CrownDoodle } from './doodles'
import { Mascot } from './mascot'
import { QuestIconView } from './quest-icon'
import { WinAnswerCheck, WinCoach } from './win-coach'

type Step = 'name' | 'domains' | 'win' | 'time' | 'status' | 'extra' | 'nudge' | 'plan'

const CORE_STEPS: Step[] = ['name', 'domains', 'win', 'time', 'status']
const BONUS_STEPS: Step[] = ['extra', 'nudge']
const ORDER: Step[] = [...CORE_STEPS, ...BONUS_STEPS]

const WIN_IDEAS = [
  'get into my dream college',
  'get fit and sleep before midnight',
  'save my first ₹10,000',
  'hit a new rank in my game',
  'learn to code and ship something',
]

const NUDGE_IDEAS = [
  { label: 'morning', time: '09:00' },
  { label: 'afternoon', time: '15:00' },
  { label: 'evening', time: '19:30' },
]

export function Onboarding({ onComplete }: { onComplete: (answers: OnboardingAnswers) => void }) {
  const [answers, setAnswers] = useState<OnboardingAnswers>({ ...EMPTY_ANSWERS, domains: [] })
  const [step, setStep] = useState<Step>('name')
  const [dir, setDir] = useState<1 | -1>(1)

  const stepIndex = ORDER.indexOf(step)
  const isBonus = BONUS_STEPS.includes(step)
  const corePosition = isBonus ? CORE_STEPS.length : stepIndex

  const patch = (partial: Partial<OnboardingAnswers>) => setAnswers((prev) => ({ ...prev, ...partial }))

  const go = (next: Step, direction: 1 | -1 = 1) => {
    setDir(direction)
    setStep(next)
  }

  const nextFrom = (current: Step) => {
    const index = ORDER.indexOf(current)
    const next = ORDER[index + 1]
    if (next) go(next, 1)
  }

  const back = () => {
    if (stepIndex > 0) go(ORDER[stepIndex - 1], -1)
  }

  const focusWinField = () => {
    const field = document.getElementById('ob-win')
    if (!(field instanceof HTMLTextAreaElement)) return
    field.focus()
    const end = field.value.length
    field.setSelectionRange(end, end)
  }

  const toggleDomain = (domain: DomainId) => {
    setAnswers((prev) => ({
      ...prev,
      domains: prev.domains.includes(domain) ? prev.domains.filter((item) => item !== domain) : [...prev.domains, domain],
    }))
  }

  const submitName = (event?: { preventDefault: () => void }) => {
    event?.preventDefault()
    patch({ name: answers.name.trim() || 'legend' })
    nextFrom('name')
  }

  const canContinue =
    step === 'domains' ? answers.domains.length > 0 : step === 'nudge' ? true : true

  const titleBlock = (() => {
    switch (step) {
      case 'name':
        return { kicker: 'question 1 of 5', title: <>first things first. what do we <span className="sq-highlight">call you</span>?</>, sub: 'no email. no password. no account. it all lives on this device.' }
      case 'domains':
        return { kicker: 'question 2 of 5', title: <>what are we making <span className="sq-highlight">2027</span> about?</>, sub: 'pick every arena you want on your sidequest. we build your 2027 checklist and daily quests from this.' }
      case 'win':
        return { kicker: 'question 3 of 5', title: <>what does <span className="sq-highlight">winning</span> look like for you?</>, sub: 'one sentence is enough. we pin your exact words to the top of your 2027 checklist.' }
      case 'time':
        return { kicker: 'question 4 of 5', title: <>how much time can you <span className="sq-highlight">actually</span> give this?</>, sub: 'be honest. this sets your daily quest load — always at least 10 tiny things a day.' }
      case 'status':
        return { kicker: 'question 5 of 5', title: <>what&apos;s your <span className="sq-highlight">current arc</span>?</>, sub: 'it goes on your profile pill. you can change it any time.' }
      case 'extra':
        return { kicker: 'bonus question · optional', title: <>anything <span className="sq-highlight">specific</span> we should build in?</>, sub: 'exams, games, a side hustle, a sport. the more you type, the more personal your plan and daily quests get.' }
      case 'nudge':
        return { kicker: 'bonus question · optional', title: <>when should we <span className="sq-highlight">nudge</span> you?</>, sub: 'one gentle daily reminder so your arc does not go quiet. in-app always; browser notification if you allow it.' }
      default:
        return { kicker: 'plan ready', title: <></>, sub: '' }
    }
  })()

  if (step === 'plan') {
    return <PlanReveal answers={answers} onOpen={() => onComplete(answers)} onBack={() => go('nudge', -1)} />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <div className="flex items-center justify-between gap-3 px-5 pt-5">
        <div className="flex items-center gap-1.5">
          <span className="sq-display text-[19px] leading-none tracking-[-0.03em]">sidequest</span>
          <CrownDoodle className="h-4 w-6" />
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border-2 border-card-line bg-card px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]">
            {isBonus ? 'bonus' : `${corePosition + 1} / 5`}
          </span>
        </div>
      </div>

      <div className="mt-3 flex gap-1.5 px-5" aria-hidden="true">
        {Array.from({ length: ORDER.length + 1 }).map((_, index) => (
          <span
            key={index}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              index <= stepIndex ? 'bg-foreground' : 'bg-border',
            )}
          />
        ))}
      </div>

      <div key={step} data-dir={dir} className={cn('sq-rise flex flex-1 flex-col px-5 pb-6 pt-6')}>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{titleBlock.kicker}</p>
        <h1 className="sq-display mt-2 text-balance text-[30px] leading-[1.02] sm:text-[34px]">{titleBlock.title}</h1>
        {titleBlock.sub ? <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">{titleBlock.sub}</p> : null}

        <div className="mt-6 flex-1">
          {step === 'name' ? (
            <form onSubmit={submitName}>
              <label htmlFor="ob-name" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                your name
              </label>
              <input
                id="ob-name"
                value={answers.name}
                autoFocus
                autoComplete="off"
                maxLength={24}
                onChange={(event) => patch({ name: event.target.value })}
                onKeyDown={(event) => {
                  // Don't submit while a CJK IME is still composing.
                  if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault()
                }}
                placeholder="type it"
                className="mt-1.5 h-14 w-full rounded-tile border-2 border-card-line bg-card px-4 text-[17px] font-bold text-foreground placeholder:font-medium placeholder:text-muted-foreground/70"
              />
              <button
                type="button"
                onClick={() => {
                  patch({ name: 'legend' })
                  nextFrom('name')
                }}
                className="mt-2 text-[13px] font-semibold text-muted-foreground underline underline-offset-4"
              >
                skip — call me legend
              </button>
            </form>
          ) : null}

          {step === 'domains' ? (
            <div role="group" aria-label="Pick your life domains" className="grid grid-cols-2 gap-2.5">
              {DOMAINS.map((domain) => {
                const active = answers.domains.includes(domain.id)
                return (
                  <button
                    key={domain.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDomain(domain.id)}
                    className={cn(
                      'relative flex min-h-[84px] flex-col items-start justify-between rounded-tile border-2 border-card-line p-3 text-left transition active:translate-y-px',
                      active ? 'bg-lime text-lime-ink' : 'bg-card text-card-foreground hover:bg-muted',
                    )}
                  >
                    <span className="flex w-full items-center justify-between">
                      <QuestIconView icon={domain.icon} className="size-6" />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-5 items-center justify-center rounded-full border-2 border-card-line',
                          active ? 'bg-card-line text-card' : 'bg-card',
                        )}
                      >
                        {active ? <Check className="size-3" strokeWidth={3.5} /> : null}
                      </span>
                    </span>
                    <span>
                      <span className="sq-display block text-[16px] leading-none">{domain.label}</span>
                      <span className="mt-1 block text-[12px] font-medium leading-snug opacity-70">{domain.pick}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : null}

          {step === 'win' ? (
            <div>
              <label htmlFor="ob-win" className="sr-only">
                What does winning look like for you?
              </label>
              <textarea
                id="ob-win"
                value={answers.win}
                rows={3}
                maxLength={WIN_MAX_LENGTH}
                autoFocus
                onChange={(event) => patch({ win: event.target.value })}
                placeholder="say it messy. e.g. get into a good college and stop being tired all the time"
                className="w-full resize-none rounded-tile border-2 border-card-line bg-card px-4 py-3.5 text-[15px] font-medium leading-relaxed text-foreground placeholder:text-muted-foreground/70"
              />
              <WinAnswerCheck value={answers.win} onAddDetail={focusWinField} />
              <WinCoach draft={answers.win} domains={answers.domains} onBackToAnswer={focusWinField} />
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">or steal one of these</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {WIN_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => patch({ win: idea })}
                    className={cn(
                      'rounded-full border-2 border-card-line px-3 py-2 text-left text-[13px] font-bold transition active:translate-y-px',
                      answers.win === idea ? 'bg-lime text-lime-ink' : 'bg-card text-card-foreground hover:bg-muted',
                    )}
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 'time' ? (
            <div role="radiogroup" aria-label="Daily time budget" className="grid grid-cols-1 gap-2.5">
              {TIME_BUDGETS.map((budget) => {
                const active = answers.timeBudget === budget.id
                return (
                  <button
                    key={budget.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => patch({ timeBudget: budget.id })}
                    className={cn(
                      'flex min-h-[64px] items-center justify-between rounded-tile border-2 border-card-line px-4 text-left transition active:translate-y-px',
                      active ? 'bg-lime text-lime-ink' : 'bg-card text-card-foreground hover:bg-muted',
                    )}
                  >
                    <span>
                      <span className="sq-display block text-[20px] leading-none">{budget.label}</span>
                      <span className="mt-1 block text-[13px] font-medium opacity-70">{budget.note}</span>
                    </span>
                    <span className="text-right">
                      <span className="sq-display block text-[22px] leading-none">{dailyQuestCount(budget.id)}</span>
                      <span className="text-[11px] font-bold uppercase tracking-[0.1em] opacity-70">quests / day</span>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : null}

          {step === 'status' ? (
            <div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Current arc">
                {STATUS_OPTIONS.map((status) => {
                  const active = answers.status === status
                  return (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={active}
                      onClick={() => patch({ status })}
                      className={cn(
                        'min-h-11 rounded-full border-2 border-card-line px-4 text-[14px] font-bold transition active:translate-y-px',
                        active ? 'bg-lavender text-lavender-ink' : 'bg-card text-card-foreground hover:bg-muted',
                      )}
                    >
                      {status}
                    </button>
                  )
                })}
              </div>
              <div className="mt-6 rounded-card bg-lavender p-5 text-lavender-ink">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-70">preview</p>
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-[13px] font-bold">
                  currently: {answers.status}
                  <span aria-hidden="true" className="inline-block size-2 rounded-full bg-coral" />
                </p>
                <p className="mt-3 text-[13px] font-medium leading-snug opacity-80">
                  it sits right under “hi, {answers.name.trim() || 'legend'}” on your home screen.
                </p>
              </div>
            </div>
          ) : null}

          {step === 'extra' ? (
            <div>
              <label htmlFor="ob-extra" className="sr-only">
                Anything specific we should build in?
              </label>
              <textarea
                id="ob-extra"
                value={answers.extra}
                rows={4}
                maxLength={240}
                autoFocus
                onChange={(event) => patch({ extra: event.target.value })}
                placeholder="e.g. SAT in march · gym 3x a week · learn python · valorant rank up · save for a bike"
                className="w-full resize-none rounded-tile border-2 border-card-line bg-card px-4 py-3.5 text-[15px] font-medium leading-relaxed text-foreground placeholder:text-muted-foreground/70"
              />
              <p className="mt-2 text-[12.5px] leading-snug text-muted-foreground">
                we read this and add real milestones to the right domain — no AI black box, just your words turned into checklist items.
              </p>
              <div className="mt-4 flex items-start gap-3 rounded-tile bg-paper-tone p-3.5 text-paper-tone-ink">
                <Mascot variant="face" className="w-14 shrink-0" />
                <p className="text-[13px] font-semibold leading-snug">
                  honest beats impressive. type what you are actually putting off, not what sounds good.
                </p>
              </div>
            </div>
          ) : null}

          {step === 'nudge' ? (
            <div>
              <div className="flex items-center gap-3 rounded-tile border-2 border-card-line bg-card px-4 py-3.5">
                <Clock className="size-5 shrink-0" aria-hidden="true" />
                <label htmlFor="ob-nudge" className="text-[13px] font-bold uppercase tracking-[0.1em]">
                  daily nudge time
                </label>
                <input
                  id="ob-nudge"
                  type="time"
                  value={answers.nudgeTime}
                  onChange={(event) => patch({ nudgeTime: event.target.value })}
                  className="ml-auto h-11 rounded-full border-2 border-card-line bg-background px-3 text-[15px] font-bold tabular-nums"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {NUDGE_IDEAS.map((idea) => (
                  <button
                    key={idea.time}
                    type="button"
                    aria-pressed={answers.nudgeTime === idea.time}
                    onClick={() => patch({ nudgeTime: answers.nudgeTime === idea.time ? '' : idea.time })}
                    className={cn(
                      'min-h-11 rounded-full border-2 border-card-line px-4 text-[13px] font-bold transition active:translate-y-px',
                      answers.nudgeTime === idea.time ? 'bg-lime text-lime-ink' : 'bg-card text-card-foreground hover:bg-muted',
                    )}
                  >
                    {idea.label} · {idea.time}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={answers.nudgeTime === ''}
                  onClick={() => patch({ nudgeTime: '' })}
                  className={cn(
                    'min-h-11 rounded-full border-2 border-card-line px-4 text-[13px] font-bold transition active:translate-y-px',
                    answers.nudgeTime === '' ? 'bg-lime text-lime-ink' : 'bg-card text-card-foreground hover:bg-muted',
                  )}
                >
                  no reminders
                </button>
              </div>
              <p className="mt-3 text-[12.5px] leading-snug text-muted-foreground">
                we only nudge you this once a day, and only about your own sidequest. no streak shaming, no spam.
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-6 flex items-center gap-3">
          {stepIndex > 0 ? (
            <button
              type="button"
              onClick={back}
              aria-label="Back"
              className="flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-card-line bg-card text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <ArrowLeft className="size-5" strokeWidth={2.6} aria-hidden="true" />
            </button>
          ) : null}

          {step === 'name' ? (
            <button
              type="button"
              onClick={(event) => submitName(event)}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
            >
              that&apos;s me
              <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
            </button>
          ) : step === 'nudge' || step === 'extra' ? (
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => go('plan', 1)}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full bg-lime px-5 text-[15px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px disabled:opacity-50"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              generate my 2027 arc
            </button>
          ) : (
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => nextFrom(step)}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px disabled:opacity-40"
            >
              {step === 'domains' && answers.domains.length === 0 ? 'pick at least one' : 'next'}
              <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
            </button>
          )}
        </div>
        {step === 'extra' || step === 'win' ? (
          <button
            type="button"
            onClick={() => (step === 'win' ? nextFrom('win') : go('plan', 1))}
            className="mx-auto mt-3 text-[13px] font-semibold text-muted-foreground underline underline-offset-4"
          >
            skip this one
          </button>
        ) : null}
      </div>
    </div>
  )
}

function PlanReveal({ answers, onOpen, onBack }: { answers: OnboardingAnswers; onOpen: () => void; onBack: () => void }) {
  const plan = useMemo(() => generatePlan(answers), [answers])
  const today = useMemo(() => generateDailyQuests(answers, localDateKey(new Date())), [answers])
  const arc = today.slice(0, 3)
  const milestoneCount = plan.reduce((total, goal) => total + goal.milestones.length, 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <div className="sq-rise flex flex-1 flex-col px-5 pb-6 pt-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">plan ready · {answers.name || 'legend'}</p>
        <h1 className="sq-display mt-2 text-balance text-[34px] leading-[0.98] sm:text-[38px]">
          your 2027 arc is <span className="sq-highlight">ready</span>.
        </h1>
        <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">
          built from your answers: {plan.length} goals, {milestoneCount} checklist items, and {today.length} quests dropping every single day.
        </p>

        <section aria-labelledby="plan-domains" className="mt-5">
          <h2 id="plan-domains" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            your 2027 checklist covers
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {answers.domains.map((domain) => {
              const meta = DOMAIN_MAP[domain]
              const count = plan.filter((goal) => goal.domain === domain).length
              return (
                <li key={domain} className="inline-flex items-center gap-1.5 rounded-full border-2 border-card-line bg-card px-3 py-1.5 text-[13px] font-bold">
                  <QuestIconView icon={meta.icon} className="size-4" />
                  {meta.label}
                  <span className="rounded-full bg-lavender px-1.5 text-[11px]">{count}</span>
                </li>
              )
            })}
          </ul>
        </section>

        <section aria-labelledby="plan-today" className="mt-5 rounded-card bg-lime p-4 text-lime-ink">
          <div className="flex items-center justify-between">
            <h2 id="plan-today" className="text-[11px] font-bold uppercase tracking-[0.16em]">
              today&apos;s arc · a taste
            </h2>
            <span className="rounded-full border-2 border-lime-ink px-2 py-0.5 text-[11px] font-bold tabular-nums">{today.length} quests today</span>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {arc.map((quest) => (
              <li key={quest.id} className="flex items-center gap-2.5 text-[14px] font-bold leading-snug">
                <span aria-hidden="true" className="size-4 shrink-0 rounded-[5px] border-2 border-lime-ink" />
                {quest.title}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] font-semibold opacity-75">
            the other {today.length - arc.length} live in your Quest Feed. finish any of them and your streak starts.
          </p>
        </section>

        <section aria-labelledby="plan-goals" className="mt-4">
          <h2 id="plan-goals" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            your 2027 checklist · {milestoneCount} things to tick
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {plan.slice(0, 4).map((goal) => (
              <li key={goal.id} className="flex items-start gap-2.5 rounded-tile bg-card px-3.5 py-3">
                <QuestIconView icon={DOMAIN_MAP[goal.domain].icon} className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[14px] font-bold leading-snug">{goal.title}</p>
                  <p className="mt-0.5 text-[12px] font-medium text-muted-foreground">{goal.milestones.length} milestones · {DOMAIN_MAP[goal.domain].label}</p>
                </div>
              </li>
            ))}
            {plan.length > 4 ? (
              <li className="px-1 text-[12.5px] font-semibold text-muted-foreground">+ {plan.length - 4} more waiting on your profile.</li>
            ) : null}
          </ul>
        </section>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
          >
            open my sidequest
            <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
          </button>
          <button type="button" onClick={onBack} className="mx-auto min-h-11 text-[13px] font-semibold text-muted-foreground underline underline-offset-4">
            tweak my answers
          </button>
        </div>
      </div>
    </div>
  )
}
