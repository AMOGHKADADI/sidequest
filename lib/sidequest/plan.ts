import {
  CHAOS_TEMPLATES,
  DAY_TEMPLATES,
  DOMAIN_IDS,
  DOMAIN_MAP,
  templateById,
  type DomainId,
  type QuestTemplate,
} from './library'
import {
  analyzeWinAnswer,
  interpretationOf,
  isWinAnswerAnalysis,
  type WinAnswerAnalysis,
  type WinInterpretation,
} from './win-interview'

/* ------------------------------------------------------------------ */
/* Onboarding answers                                                  */
/* ------------------------------------------------------------------ */

export type TimeBudget = '5' | '15' | '30' | '60'

export interface OnboardingAnswers {
  name: string
  domains: DomainId[]
  /** Q3 — what winning 2027 looks like, in their own words. */
  win: string
  /**
   * Structured reading of `win`, derived from the confirmed text when onboarding
   * completes. Optional so answers saved before this feature still load. It never
   * replaces `win` — the user's exact words remain the source of truth.
   */
  winAnalysis?: WinAnswerAnalysis
  /** Q4 — realistic minutes per day. Decides how many daily quests are dealt. */
  timeBudget: TimeBudget
  /** Q5 — the "currently:" status pill. */
  status: string
  /** Optional — specifics like exams, games, side hustles. */
  extra: string
  /** Optional — "HH:MM" local time for the daily nudge. Empty string = off. */
  nudgeTime: string
}

export const EMPTY_ANSWERS: OnboardingAnswers = {
  name: '',
  domains: [],
  win: '',
  timeBudget: '15',
  status: 'trying',
  extra: '',
  nudgeTime: '',
}

export const TIME_BUDGETS: { id: TimeBudget; label: string; note: string }[] = [
  { id: '5', label: '5 min', note: 'tiny quests. zero excuses.' },
  { id: '15', label: '15 min', note: 'a small daily arc.' },
  { id: '30', label: '30 min', note: 'proper lock-in energy.' },
  { id: '60', label: '1 hr+', note: 'the full sidequest experience.' },
]

/* ------------------------------------------------------------------ */
/* Date helpers (local time zone)                                      */
/* ------------------------------------------------------------------ */

export function localDateKey(value: Date | string = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(value: Date, days: number): Date {
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return date
}

export function startOfWeek(value: Date): Date {
  const date = new Date(value.getFullYear(), value.getMonth(), value.getDate())
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return date
}

export function weekStartKey(value: Date): string {
  return localDateKey(startOfWeek(value))
}

export function formatWeekRange(weekStart: Date): string {
  const end = addDays(weekStart, 6)
  const fmt = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${fmt(weekStart)} – ${fmt(end)}`
}

export function dayIndexFor(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000)
}

function positiveMod(value: number, length: number): number {
  return ((value % length) + length) % length
}

/* ------------------------------------------------------------------ */
/* Daily quests — at least 10, every day, deterministic per date       */
/* ------------------------------------------------------------------ */

export const MIN_DAILY_QUESTS = 10

export interface DailyQuest extends QuestTemplate {
  /** Stable id: `${dateKey}#${templateId}`. Used as the completion key. */
  id: string
  templateId: string
  dateKey: string
  /** True for the first three quests: they form Today's Arc on Home. */
  arc: boolean
}

export function dailyQuestCount(timeBudget: TimeBudget): number {
  return timeBudget === '60' ? 12 : MIN_DAILY_QUESTS
}

/**
 * Deterministic generator: the same answers + date always produce the same
 * list, so quests can be derived on the fly while completions are stored by
 * quest id. Rotates through each chosen domain's pool plus one IRL staple and
 * one chaos staple, guaranteeing at least 10 distinct quests per day.
 */
export function generateDailyQuests(answers: Pick<OnboardingAnswers, 'domains' | 'timeBudget'>, dateKey: string): DailyQuest[] {
  const domains = answers.domains.length > 0 ? answers.domains : (['study'] as DomainId[])
  const count = dailyQuestCount(answers.timeBudget)
  const day = dayIndexFor(dateKey)
  const used = new Set<string>()
  const picked: QuestTemplate[] = []

  const takeUnused = (pool: readonly QuestTemplate[], startSeed: number) => {
    const start = positiveMod(startSeed, pool.length)
    for (let i = 0; i < pool.length; i += 1) {
      const template = pool[(start + i) % pool.length]
      if (used.has(template.id)) continue
      used.add(template.id)
      picked.push(template)
      return true
    }
    return false
  }

  const coreSlots = Math.max(count - 2, 0)
  const rounds = new Map<DomainId, number>()

  let cursor = 0
  let guard = 0
  while (picked.length < coreSlots && guard < 200) {
    const domain = domains[cursor % domains.length]
    const round = rounds.get(domain) ?? 0
    rounds.set(domain, round + 1)
    cursor += 1
    guard += 1
    const seed = day * 3 + DOMAIN_IDS.indexOf(domain) * 2 + round * 5
    takeUnused(DAY_TEMPLATES[domain], seed)
  }

  // Two universal staples every day: one IRL, one chaos.
  const irlPool = DAY_TEMPLATES.irl
  takeUnused(irlPool, day + 1)
  const chaosPool = CHAOS_TEMPLATES
  takeUnused(chaosPool, day * 2 + 1)

  // Top up if the domain pools ran dry (one domain, 12-quest day): rotate
  // through the chosen domains and the chaos pool until we hit the count.
  const topUpSources: { pool: readonly QuestTemplate[]; salt: number }[] = [
    ...domains.map((domain, index) => ({ pool: DAY_TEMPLATES[domain], salt: index })),
    { pool: CHAOS_TEMPLATES, salt: 7 },
  ]
  let topGuard = 0
  while (picked.length < count && topGuard < 100) {
    const source = topUpSources[topGuard % topUpSources.length]
    takeUnused(source.pool, day * 5 + source.salt * 3 + topGuard)
    topGuard += 1
  }

  return picked.slice(0, count).map((template, index) => ({
    ...template,
    id: `${dateKey}#${template.id}`,
    templateId: template.id,
    dateKey,
    arc: index < 3,
  }))
}

export function dailyQuestByTemplate(dateKey: string, templateId: string): Pick<QuestTemplate, 'id' | 'title' | 'domain' | 'icon'> | undefined {
  return templateById(templateId)
}

export function arcTitleFor(answers: Pick<OnboardingAnswers, 'domains'>): string {
  const lead = answers.domains[0] ?? 'study'
  return DOMAIN_MAP[lead]?.arcTitle ?? 'LOCK IN ARC'
}

/* ------------------------------------------------------------------ */
/* 2027 checklist plan — generated from the onboarding answers         */
/* ------------------------------------------------------------------ */

export interface PlanGoalSeed {
  id: string
  domain: DomainId
  title: string
  why: string
  milestones: string[]
  pinned?: boolean
  /** Present on the pinned goal: validated reading of the confirmed win answer. */
  interpretation?: WinInterpretation
}

interface DomainPlan {
  title: string
  why: string
  milestones: string[]
}

const DOMAIN_PLANS: Record<DomainId, DomainPlan[]> = {
  study: [
    {
      title: 'pass the year without losing it',
      why: 'grades up. sanity intact.',
      milestones: [
        'finish one full chapter a week',
        'do 12 practice questions before reels (2× a week)',
        'one 25-minute review every Sunday',
        'ask for help the same day you are stuck',
      ],
    },
    {
      title: 'become the person who actually studies',
      why: 'the vibe shift is the whole plan.',
      milestones: [
        'phone in another room for 25-minute sprints',
        'make 5 flashcards after every class',
        'teach one topic out loud each week',
      ],
    },
  ],
  money: [
    {
      title: 'stop the leak',
      why: 'small leaks sink whole months.',
      milestones: [
        '₹0 spend day once a week',
        'cancel the subscription you forgot about',
        'wait 24 hours on any cart',
        'log every spend for 7 days straight',
      ],
    },
    {
      title: 'build the bag',
      why: 'future-you is watching.',
      milestones: [
        'save 10% of whatever comes in this month',
        'check where your money went every Sunday',
        'try one small way to earn on the side',
      ],
    },
  ],
  body: [
    {
      title: 'get the body moving',
      why: 'movement, not punishment.',
      milestones: [
        'move 20 minutes, 3× a week',
        'drink water before every meal',
        '10-minute walk outside daily',
      ],
    },
    {
      title: 'fix the sleep arc',
      why: 'sleep is the cheat code.',
      milestones: [
        'lights out before midnight on weekdays',
        'no screens for 20 minutes before bed',
        'eat one real meal away from your desk',
      ],
    },
  ],
  creative: [
    {
      title: 'make stuff, badly first',
      why: 'draft zero is the whole game.',
      milestones: [
        'finish one ugly first draft every week',
        'share or post one thing a month',
        '10-minute brain dump whenever you are stuck',
      ],
    },
    {
      title: 'find your style',
      why: 'taste comes from volume.',
      milestones: ['make 3 things just for you', 'study one creator you love', 'try one new medium or tool'],
    },
  ],
  friends: [
    {
      title: 'be the friend who texts back',
      why: 'friendship is just remembering.',
      milestones: [
        'text back within 24 hours',
        'plan one hangout a month',
        'send a voice note instead of “we should catch up”',
      ],
    },
    {
      title: 'find your people',
      why: 'showing up twice is the secret.',
      milestones: ['join one club, community or server', 'start one conversation a week', 'show up twice before deciding you hate it'],
    },
  ],
  gaming: [
    {
      title: 'rank up without the tilt',
      why: 'tilt is the real final boss.',
      milestones: ['warm up 10 minutes before ranked', 'stop after 2 losses in a row', 'review one clip a week'],
    },
    {
      title: 'make gaming count for something',
      why: 'the backlog haunts you.',
      milestones: ['finish one game from the backlog', 'share one clip or idea a month', 'keep one screen-free hour a day'],
    },
  ],
  career: [
    {
      title: 'get your name out there',
      why: 'opportunities are just people who know you exist.',
      milestones: [
        'fix your bio and resume in one sitting',
        'DM one person a month who does the job you want',
        'add one project or proof to your portfolio',
      ],
    },
    {
      title: 'earn your first yes',
      why: 'unready and applied beats ready and ignored.',
      milestones: ['apply to one thing before it feels ready', 'ship one tiny project', 'ask for one piece of feedback'],
    },
  ],
  irl: [
    {
      title: 'touch grass (literally)',
      why: 'outside is free content.',
      milestones: ['go outside once a day, 10 minutes', 'keep one surface clean', 'make your bed before your phone'],
    },
    {
      title: 'reset your space',
      why: 'a clean room is a quiet brain.',
      milestones: ['do the dish as you go', 'one laundry step a day', 'bag reset every night'],
    },
  ],
}

interface KeywordRule {
  pattern: RegExp
  domain: DomainId
  milestone: (match: RegExpMatchArray, text: string) => string
}

const KEYWORD_RULES: KeywordRule[] = [
  { pattern: /\bsat\b/i, domain: 'study', milestone: () => 'one full SAT reading section a week' },
  { pattern: /\b(jee|neet|boards?|cbse|icse|mocks?)\b/i, domain: 'study', milestone: () => 'one full mock test every weekend' },
  {
    pattern: /\b(python|coding|code|programming|javascript|java|dsa|web\s?dev)\b/i,
    domain: 'study',
    milestone: () => 'write code for 20 minutes, 3× a week',
  },
  {
    pattern: /\b(maths?|physics|chemistry|chem|biology|bio|history|english|economics|accounts)\b/i,
    domain: 'study',
    milestone: (match) => `revise ${match[1].toLowerCase()} for 15 minutes before bed`,
  },
  { pattern: /\bgym\b/i, domain: 'body', milestone: () => 'actually go to the gym, 2× a week' },
  { pattern: /\b(weight|abs|fat|muscle|bulk|slim|diet)\b/i, domain: 'body', milestone: () => 'log what you eat for 7 days, no judgement' },
  { pattern: /\b(run|running|cardio|steps)\b/i, domain: 'body', milestone: () => 'one easy 15-minute run every other day' },
  { pattern: /\b(sleep|5\s?am|6\s?am|wake\s?up\s?early)\b/i, domain: 'body', milestone: () => 'lights out before midnight on weeknights' },
  { pattern: /\b(instagram|insta|youtube|tiktok|content|creator)\b/i, domain: 'creative', milestone: () => 'post one thing a week, even if it is rough' },
  { pattern: /\b(draw|drawing|sketch|paint|painting|art)\b/i, domain: 'creative', milestone: () => 'sketch for 10 minutes a day' },
  { pattern: /\b(guitar|piano|sing|singing|music|song)\b/i, domain: 'creative', milestone: () => 'practice 10 minutes before you open your phone' },
  {
    pattern: /\b(valorant|bgmi|freefire|minecraft|gta|fps|rank|ranked|elo|chess|esports?)\b/i,
    domain: 'gaming',
    milestone: () => 'warm up 10 minutes before ranked, every session',
  },
  { pattern: /\b(portfolio|resume|cv)\b/i, domain: 'career', milestone: () => 'add one real thing to your portfolio every month' },
  { pattern: /\b(internship|job|placement|interview)\b/i, domain: 'career', milestone: () => 'apply to two openings a week, even the scary ones' },
  { pattern: /\b(business|startup|side\s?hustle|freelance|client)\b/i, domain: 'career', milestone: () => 'talk to one potential customer every week' },
  { pattern: /(₹|rupees?|\bsave|savings|invest|\bmoney\b|broke)/i, domain: 'money', milestone: () => 'save 10% of whatever comes in this month' },
  { pattern: /\b(clean|room|messy|organis|organiz|hostel)\b/i, domain: 'irl', milestone: () => '10-minute room reset every night' },
  { pattern: /\b(phone|screen\s?time|scroll|reels)\b/i, domain: 'irl', milestone: () => 'phone out of the bedroom at night' },
  { pattern: /\b(friends?|social|party|people|date)\b/i, domain: 'friends', milestone: () => 'plan one hangout every month' },
]

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function shorten(value: string, max: number): string {
  const text = cleanText(value).replace(/[.!?]+$/, '')
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim()}…`
}

function detectDomain(text: string): DomainId | null {
  const scores = new Map<DomainId, number>()
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(text)) scores.set(rule.domain, (scores.get(rule.domain) ?? 0) + 1)
  }
  let best: DomainId | null = null
  let bestScore = 0
  for (const [domain, score] of scores) {
    if (score > bestScore) {
      best = domain
      bestScore = score
    }
  }
  return best
}

/**
 * Turns the onboarding answers into a 2027 checklist:
 * two template goals per chosen domain, the user's own "win" pinned as a goal,
 * and concrete milestones pulled from whatever specifics they typed.
 */
export function generatePlan(answers: OnboardingAnswers): PlanGoalSeed[] {
  const domains = answers.domains.length > 0 ? answers.domains : (['study'] as DomainId[])
  const goals: PlanGoalSeed[] = []

  for (const domain of domains) {
    DOMAIN_PLANS[domain].forEach((plan, index) => {
      goals.push({
        id: `plan-${domain}-${index}`,
        domain,
        title: plan.title,
        why: plan.why,
        milestones: [...plan.milestones],
      })
    })
  }

  // Personal specifics become extra milestones on the right domain's first goal.
  const extra = cleanText(answers.extra)
  if (extra) {
    let added = 0
    for (const rule of KEYWORD_RULES) {
      if (added >= 5) break
      const match = extra.match(rule.pattern)
      if (!match) continue
      const title = rule.milestone(match, extra)
      let target = goals.find((goal) => goal.domain === rule.domain && !goal.pinned)
      if (!target) {
        // They mentioned something specific in a domain they did not pick —
        // give that domain its first checklist goal anyway.
        const template = DOMAIN_PLANS[rule.domain][0]
        target = {
          id: `plan-${rule.domain}-specific`,
          domain: rule.domain,
          title: template.title,
          why: template.why,
          milestones: [...template.milestones],
        }
        goals.push(target)
      }
      if (target.milestones.includes(title)) continue
      target.milestones.push(title)
      added += 1
    }
  }

  const win = cleanText(answers.win)
  if (win.length >= 3) {
    const domain = detectDomain(`${answers.win} ${answers.extra}`) ?? domains[0]
    // Use the stored reading only when it was derived from this exact text;
    // otherwise re-derive so downstream planning never sees stale data.
    const analysis =
      isWinAnswerAnalysis(answers.winAnalysis) && cleanText(answers.winAnalysis.original) === win
        ? answers.winAnalysis
        : analyzeWinAnswer(win)
    goals.unshift({
      id: 'plan-pinned',
      domain,
      title: shorten(win, 72),
      why: 'your words. we are holding you to it.',
      pinned: true,
      interpretation: interpretationOf(analysis),
      milestones: [
        'make the first tiny move today',
        'do it twice in one week',
        'tell one person or log it here',
        'check in on this on the 1st of next month',
      ],
    })
  }

  return goals
}

export function planSummary(answers: OnboardingAnswers): { goalCount: number; milestoneCount: number; dailyCount: number } {
  const plan = generatePlan(answers)
  return {
    goalCount: plan.length,
    milestoneCount: plan.reduce((total, goal) => total + goal.milestones.length, 0),
    dailyCount: dailyQuestCount(answers.timeBudget),
  }
}
