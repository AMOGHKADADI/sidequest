import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { CHAOS_TEMPLATES, DAY_TEMPLATES } from '../lib/sidequest/library'
import {
  MIN_DAILY_QUESTS,
  addDays,
  dailyQuestCount,
  generateDailyQuests,
  generatePlan,
  localDateKey,
  type OnboardingAnswers,
} from '../lib/sidequest/plan'
import {
  BADGES,
  buildNudges,
  computeStreak,
  computeXp,
  createInitialState,
  domainScore,
  getWeekMetrics,
  levelProgress,
  mainCharacterEnergy,
  type SideQuestState,
} from '../lib/sidequest/store'

const ANSWERS: OnboardingAnswers = {
  name: 'tester',
  domains: ['study', 'body', 'money'],
  win: 'get into my dream college and stop being tired',
  timeBudget: '15',
  status: 'locked in',
  extra: 'SAT in march, gym 3x a week, valorant rank up, learn python, save ₹10000',
  nudgeTime: '',
}

describe('daily quest generation', () => {
  it('deals at least 10 distinct quests every day for every time budget', () => {
    for (const timeBudget of ['5', '15', '30', '60'] as const) {
      for (let offset = 0; offset < 30; offset += 1) {
        const dateKey = localDateKey(addDays(new Date(2027, 0, 1), offset))
        const quests = generateDailyQuests({ domains: ['study'], timeBudget }, dateKey)
        assert.ok(quests.length >= MIN_DAILY_QUESTS, `${dateKey} ${timeBudget} returned ${quests.length}`)
        assert.equal(quests.length, dailyQuestCount(timeBudget))
        assert.equal(new Set(quests.map((quest) => quest.templateId)).size, quests.length, 'no duplicate quests in a day')
        assert.equal(quests.filter((quest) => quest.arc).length, 3)
      }
    }
  })

  it('is deterministic for the same answers and date, and rotates across days', () => {
    const day1 = generateDailyQuests(ANSWERS, '2027-01-05').map((quest) => quest.templateId)
    const again = generateDailyQuests(ANSWERS, '2027-01-05').map((quest) => quest.templateId)
    const day2 = generateDailyQuests(ANSWERS, '2027-01-06').map((quest) => quest.templateId)
    assert.deepEqual(day1, again)
    assert.notDeepEqual(day1, day2)
  })

  it('keeps Today’s Arc inside the chosen domains', () => {
    const quests = generateDailyQuests(ANSWERS, '2027-02-14')
    for (const arcQuest of quests.filter((quest) => quest.arc)) {
      assert.ok(ANSWERS.domains.includes(arcQuest.domain), `${arcQuest.templateId} came from ${arcQuest.domain}`)
    }
    const irl = quests.filter((quest) => quest.tags.includes('irl'))
    const chaos = quests.filter((quest) => quest.tags.includes('chaos'))
    assert.ok(irl.length >= 1, 'every day includes an IRL staple')
    assert.ok(chaos.length >= 1, 'every day includes a chaos staple')
  })

  it('always includes a chaos quest even when the user picked only one domain', () => {
    const quests = generateDailyQuests({ domains: ['money'], timeBudget: '5' }, '2027-03-01')
    assert.equal(quests.length, 10)
    assert.ok(quests.some((quest) => quest.tags.includes('chaos')))
    assert.ok(quests.some((quest) => quest.tags.includes('irl')))
  })

  it('never returns a quest id outside the library', () => {
    const ids = new Set([...Object.values(DAY_TEMPLATES).flat(), ...CHAOS_TEMPLATES].map((quest) => quest.id))
    const quests = generateDailyQuests(ANSWERS, '2027-04-09')
    for (const quest of quests) assert.ok(ids.has(quest.templateId), quest.templateId)
  })
})

describe('2027 plan generation', () => {
  it('builds two goals per chosen domain plus a pinned goal from the user’s words', () => {
    const plan = generatePlan(ANSWERS)
    for (const domain of ANSWERS.domains) {
      assert.ok(plan.filter((goal) => goal.domain === domain).length >= 2, `missing goals for ${domain}`)
    }
    const pinned = plan.find((goal) => goal.pinned)
    assert.ok(pinned)
    assert.match(pinned!.title, /dream college/i)
    assert.equal(pinned!.domain, 'study')
  })

  it('turns specifics into milestones on the matching domain', () => {
    const plan = generatePlan(ANSWERS)
    const milestones = plan.flatMap((goal) => goal.milestones.map((title) => ({ domain: goal.domain, title })))
    assert.ok(milestones.some((item) => item.domain === 'study' && /SAT/i.test(item.title)))
    assert.ok(milestones.some((item) => item.domain === 'study' && /code/i.test(item.title)))
    assert.ok(milestones.some((item) => item.domain === 'body' && /gym/i.test(item.title)))
    assert.ok(milestones.some((item) => item.domain === 'gaming' && /ranked/i.test(item.title)))
    assert.ok(milestones.some((item) => item.domain === 'money' && /10%/i.test(item.title)))
  })

  it('works with an empty, skipped onboarding', () => {
    const plan = generatePlan({ ...ANSWERS, win: '', extra: '', domains: [] })
    assert.ok(plan.length >= 2)
    assert.ok(plan.every((goal) => goal.milestones.length > 0))
  })
})

function stateWith(onboardedAnswers: OnboardingAnswers): SideQuestState {
  const state = createInitialState()
  return {
    ...state,
    onboarded: true,
    answers: onboardedAnswers,
    goals: generatePlan(onboardedAnswers).map((goal) => ({
      id: goal.id,
      domain: goal.domain,
      title: goal.title,
      why: goal.why,
      pinned: goal.pinned,
      source: 'plan',
      milestones: goal.milestones.map((title, index) => ({ id: `${goal.id}-${index}`, title, done: false })),
      createdAt: new Date(2026, 11, 30).toISOString(),
    })),
  }
}

describe('progress metrics', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0) // Wednesday Dec 30 2026
  const day = (offset: number) => localDateKey(addDays(now, offset))

  it('starts a fresh user at zero across the board', () => {
    const state = stateWith(ANSWERS)
    assert.equal(computeXp(state), 0)
    assert.equal(computeStreak(state, now), 0)
    assert.equal(mainCharacterEnergy(state, now), 0)
    assert.equal(domainScore(state, 'study', now), 0)
    assert.equal(levelProgress(0).level, 1)
    assert.equal(BADGES.filter((badge) => badge.earned(state, now)).length, 0)
  })

  it('counts XP, streak, energy and week stats from real completions', () => {
    const base = stateWith(ANSWERS)
    const today = generateDailyQuests(ANSWERS, day(0))
    const yesterday = generateDailyQuests(ANSWERS, day(-1))
    const state: SideQuestState = {
      ...base,
      completions: {
        [today[0].id]: now.toISOString(),
        [today[1].id]: now.toISOString(),
        [yesterday[0].id]: addDays(now, -1).toISOString(),
      },
      moods: { [day(-1)]: 'low' },
    }
    assert.equal(computeXp(state), 30)
    assert.equal(computeStreak(state, now), 2)
    assert.ok(mainCharacterEnergy(state, now) > 0)

    const metrics = getWeekMetrics(state, now)
    assert.equal(metrics.questsCleared, 3)
    assert.equal(metrics.crashoutsAvoided, 1, 'a low-mood day that still cleared a quest counts')
    assert.equal(metrics.questDelta, null, 'first week of data reports null delta')
    assert.ok(metrics.energy > 0)

    const before = domainScore(state, today[0].domain, now)
    assert.ok(before > 0, 'doing quests moves the domain score')
  })

  it('ticks milestones for XP and domain progress', () => {
    const base = stateWith(ANSWERS)
    const goal = base.goals[0]
    const state: SideQuestState = {
      ...base,
      goals: base.goals.map((entry) =>
        entry.id !== goal.id
          ? entry
          : { ...entry, milestones: entry.milestones.map((ms, index) => (index === 0 ? { ...ms, done: true, doneAt: now.toISOString() } : ms)) },
      ),
    }
    assert.equal(computeXp(state), 15)
    assert.ok(domainScore(state, goal.domain, now) > 0)
  })

  it('builds gentle nudges for a fresh day and a quiet domain', () => {
    const state = stateWith(ANSWERS)
    const nudges = buildNudges(state, now)
    assert.ok(nudges.length > 0)
    assert.ok(nudges.some((nudge) => nudge.id === 'fresh-day'))
    assert.ok(nudges.some((nudge) => nudge.id.startsWith('quiet-')))
  })
})
