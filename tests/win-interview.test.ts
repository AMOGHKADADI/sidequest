import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { EMPTY_ANSWERS, generatePlan, type OnboardingAnswers } from '../lib/sidequest/plan'
import { DOMAINS } from '../lib/sidequest/library'
import {
  WIN_AI_PROVIDERS,
  WIN_MAX_LENGTH,
  WIN_QUESTION,
  analyzeWinAnswer,
  buildWinInterviewPrompt,
  interpretationOf,
  isWinAnswerAnalysis,
  winAiProvider,
  type WinAiProviderId,
  type WinAnswerAnalysis,
} from '../lib/sidequest/win-interview'

const PROVIDER_IDS = WIN_AI_PROVIDERS.map((provider) => provider.id) as WinAiProviderId[]

function baseAnswers(win: string, winAnalysis?: WinAnswerAnalysis): OnboardingAnswers {
  return {
    ...EMPTY_ANSWERS,
    name: 'tester',
    domains: ['study', 'body'],
    win,
    winAnalysis,
    extra: '',
    status: 'trying',
    nudgeTime: '',
  }
}

describe('cross-AI interview prompts', () => {
  it('offers all four provider choices with verified destinations only', () => {
    assert.deepEqual(PROVIDER_IDS, ['chatgpt', 'gemini', 'claude', 'any'])
    for (const provider of WIN_AI_PROVIDERS) {
      if (provider.id === 'any') assert.equal(provider.url, null)
      else assert.match(provider.url ?? '', /^https:\/\/(chatgpt\.com|gemini\.google\.com|claude\.ai)\//)
    }
  })

  for (const providerId of PROVIDER_IDS) {
    it(`generates a self-contained interview prompt for ${providerId}`, () => {
      const prompt = buildWinInterviewPrompt({ provider: providerId, domains: ['study', 'body'], draft: '' })

      // Exact question and its purpose in onboarding.
      assert.ok(prompt.includes(WIN_QUESTION))
      assert.match(prompt, /step 3 of 5/i)
      assert.match(prompt, /2027/)
      assert.match(prompt, /Areas I already said 2027 is about: Study, Body\./)
      assert.match(prompt, /nothing yet/)

      // 3-to-5 question interview, adaptive follow-ups, options and free answers.
      assert.match(prompt, /3 to 5 short questions/)
      assert.match(prompt, /one at a time/i)
      assert.match(prompt, /based on what I just said/i)
      assert.match(prompt, /optional suggestions/i)
      assert.match(prompt, /in my own words or skip/i)
      assert.match(prompt, /I don't know/i)

      // Honesty guardrails.
      assert.match(prompt, /Do not assume personal facts/i)
      assert.match(prompt, /Do not invent ambitions/i)
      assert.match(prompt, /separate my words from your ideas/i)
      assert.match(prompt, /generic clichés/i)

      // Output contract: first person, concise, final answer only.
      assert.match(prompt, /first person/i)
      assert.match(prompt, /ONLY my final answer/i)
      assert.match(prompt, /no preamble/i)
      assert.match(prompt, /160 characters/)

      // Privacy: never ask for sensitive information.
      assert.match(prompt, /passwords, bank or card details/i)
      assert.match(prompt, /Start now by asking your first question\./)

      assert.ok(prompt.length > 1200, 'prompt should be complete, not a stub')
    })
  }

  it('keeps the Any AI prompt free of provider names and uses provider-specific ground rules elsewhere', () => {
    const prompts = Object.fromEntries(
      PROVIDER_IDS.map((id) => [id, buildWinInterviewPrompt({ provider: id, domains: [], draft: '' })]),
    ) as Record<WinAiProviderId, string>

    assert.doesNotMatch(prompts.any, /chatgpt|openai|gemini|google|anthropic|claude/i)
    assert.match(prompts.any, /Do not rely on saved memory, browsing, tools, integrations/i)

    assert.match(prompts.chatgpt, /ChatGPT memory/)
    assert.match(prompts.gemini, /Google Search/)
    assert.match(prompts.claude, /Claude memory/)
    assert.notEqual(prompts.chatgpt, prompts.any)
  })

  it('includes the current draft and handles empty domains', () => {
    const prompt = buildWinInterviewPrompt({
      provider: 'any',
      domains: [],
      draft: '  get fit\nand sleep before midnight ',
    })
    assert.match(prompt, /I have not picked any yet/)
    assert.match(prompt, /What I have typed in the answer box so far: "get fit and sleep before midnight"/)
  })

  it('truncates an oversized draft to the answer-field limit', () => {
    const prompt = buildWinInterviewPrompt({ provider: 'claude', domains: [], draft: 'a'.repeat(300) })
    assert.equal(prompt.includes('a'.repeat(WIN_MAX_LENGTH + 1)), false)
    assert.ok(prompt.includes('a'.repeat(WIN_MAX_LENGTH)))
  })
})

describe('deterministic win answer analysis', () => {
  it('returns an empty reading for a blank answer', () => {
    const analysis = analyzeWinAnswer('   ')
    assert.equal(analysis.ambiguity, 'empty')
    assert.equal(analysis.original, '')
    assert.equal(analysis.confidence, 0)
    assert.equal(analysis.clarification, null)
    assert.deepEqual(analysis.outcomes, [])
  })

  it('flags “I want to be successful” as vague without inventing specifics', () => {
    const analysis = analyzeWinAnswer('I want to be successful')
    assert.equal(analysis.ambiguity, 'vague')
    assert.equal(analysis.original, 'I want to be successful')
    assert.equal(analysis.normalizedGoal, 'be successful')
    assert.equal(analysis.clarification, 'What would success look like in practice?')
    assert.ok(analysis.missingInformation.includes('what success looks like in practice'))
    assert.deepEqual(analysis.measurableIndicators, [])
    assert.deepEqual(analysis.constraints, [])
    assert.doesNotMatch(JSON.stringify(analysis), /\d{4}|₹|\d+%/)
  })

  it('accepts “I don’t know” gracefully with a gentle clarification', () => {
    const analysis = analyzeWinAnswer("I don't know")
    assert.equal(analysis.ambiguity, 'vague')
    assert.ok(analysis.clarification)
    assert.match(analysis.clarification ?? '', /what would be different/i)
    assert.deepEqual(analysis.measurableIndicators, [])
  })

  it('keeps the original wording separate from the normalized goal', () => {
    const raw = '  I want to Get   into my dream college and stop being tired all the time  '
    const analysis = analyzeWinAnswer(raw)
    assert.equal(analysis.original, raw.trim())
    assert.notEqual(analysis.normalizedGoal, analysis.original)
    assert.match(analysis.original, /Get {3}into/)
    assert.match(analysis.normalizedGoal, /^get into my dream college/i)
    assert.equal(analysis.ambiguity, 'clear')
    assert.equal(analysis.clarification, null)
    assert.deepEqual(analysis.domains, ['study', 'body'])
    assert.deepEqual(analysis.outcomes, ['get into my dream college', 'stop being tired all the time'])
    assert.equal(analysis.outcomes.length, 2)
  })

  it('extracts explicit constraints and measurable indicators only when written', () => {
    const analysis = analyzeWinAnswer('save ₹10,000 for a new laptop without asking my parents')
    assert.deepEqual(analysis.domains, ['money'])
    assert.ok(analysis.measurableIndicators.some((item) => item.includes('₹10,000')))
    assert.equal(analysis.measurableIndicators.includes('10,000'), false)
    assert.ok(analysis.constraints.some((item) => /without asking my parents/i.test(item)))
    assert.equal(analysis.ambiguity, 'clear')
  })

  it('notes missing specifics without fabricating them', () => {
    const analysis = analyzeWinAnswer('hit a new rank in my game')
    assert.deepEqual(analysis.domains, ['gaming'])
    assert.equal(analysis.ambiguity, 'clear')
    assert.ok(analysis.missingInformation.includes('which rank or how far'))
    assert.doesNotMatch(JSON.stringify(analysis.normalizedGoal), /\d/)
  })

  it('never forces a clarification for concrete suggested answers', () => {
    for (const idea of [
      'get into my dream college',
      'get fit and sleep before midnight',
      'save my first ₹10,000',
      'hit a new rank in my game',
      'learn to code and ship something',
    ]) {
      const analysis = analyzeWinAnswer(idea)
      assert.notEqual(analysis.ambiguity, 'vague', idea)
      assert.equal(analysis.clarification, null, idea)
    }
  })

  it('round-trips through JSON and validates stored analyses', () => {
    const analysis = analyzeWinAnswer('save ₹10,000 for a new laptop without asking my parents')
    const parsed: unknown = JSON.parse(JSON.stringify(analysis))
    assert.equal(isWinAnswerAnalysis(parsed), true)
    assert.equal(isWinAnswerAnalysis({ ...analysis, outcomes: 'nope' }), false)
    assert.equal(isWinAnswerAnalysis({ ...analysis, ambiguity: 'maybe' }), false)
    assert.equal(isWinAnswerAnalysis({ ...analysis, domains: ['not-a-domain'] }), false)
    assert.equal(isWinAnswerAnalysis(null), false)
    assert.deepEqual(interpretationOf(analysis), {
      normalizedGoal: analysis.normalizedGoal,
      domains: analysis.domains,
      outcomes: analysis.outcomes,
      constraints: analysis.constraints,
      measurableIndicators: analysis.measurableIndicators,
      missingInformation: analysis.missingInformation,
      ambiguity: analysis.ambiguity,
    })
  })

  it('every DOMAIN_MAP label used in prompts exists', () => {
    const prompt = buildWinInterviewPrompt({
      provider: 'any',
      domains: DOMAINS.map((domain) => domain.id),
      draft: '',
    })
    for (const domain of DOMAINS) assert.ok(prompt.includes(domain.label), domain.label)
    assert.ok(winAiProvider('any').url === null)
  })
})

describe('annual planning integration', () => {
  it('pins the original win wording and attaches the validated interpretation', () => {
    const analysis = analyzeWinAnswer('get into my dream college and stop being tired')
    const plan = generatePlan(baseAnswers('get into my dream college and stop being tired', analysis))
    const pinned = plan.find((goal) => goal.pinned)
    assert.ok(pinned)
    assert.equal(pinned!.title, 'get into my dream college and stop being tired')
    assert.deepEqual(pinned!.interpretation, interpretationOf(analysis))
    assert.equal(pinned!.domain, 'study')
  })

  it('keeps vague answers vague in the plan instead of inventing specifics', () => {
    const plan = generatePlan(baseAnswers('I want to be successful', analyzeWinAnswer('I want to be successful')))
    const pinned = plan.find((goal) => goal.pinned)
    assert.ok(pinned)
    assert.equal(pinned!.title, 'I want to be successful')
    assert.equal(pinned!.interpretation?.ambiguity, 'vague')
    assert.equal(pinned!.interpretation?.normalizedGoal, 'be successful')
    assert.deepEqual(pinned!.interpretation?.measurableIndicators, [])
  })

  it('re-derives the interpretation when the stored one is stale or malformed', () => {
    const stale = analyzeWinAnswer('save ₹5000')
    const fromStale = generatePlan(baseAnswers('get into my dream college', stale))
    const stalePinned = fromStale.find((goal) => goal.pinned)
    assert.equal(stalePinned!.interpretation?.normalizedGoal, 'get into my dream college')
    assert.deepEqual(stalePinned!.interpretation?.domains, ['study'])

    const tampered = { ...analyzeWinAnswer('get into my dream college'), outcomes: 'broken' } as unknown as WinAnswerAnalysis
    const fromTampered = generatePlan(baseAnswers('get into my dream college', tampered))
    assert.deepEqual(fromTampered.find((goal) => goal.pinned)!.interpretation?.outcomes, ['get into my dream college'])
  })

  it('works when the question is skipped (no pinned goal, no interpretation)', () => {
    const plan = generatePlan(baseAnswers('', analyzeWinAnswer('')))
    assert.equal(plan.some((goal) => goal.pinned), false)
    assert.ok(plan.length >= 2)
    assert.ok(plan.every((goal) => goal.interpretation === undefined))
  })
})
